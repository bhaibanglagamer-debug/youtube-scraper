import { NextRequest, NextResponse } from 'next/server';
import { google } from 'googleapis';

const SHEET_ID = process.env.GOOGLE_SHEETS_ID!;
const SHEET_NAME = 'Sheet1'; // Change this if your sheet tab has a different name

function getAuth() {
    const credentials = JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_JSON!);
    return new google.auth.GoogleAuth({
        credentials,
        scopes: ['https://www.googleapis.com/auth/spreadsheets'],
    });
}

// GET: Fetch all existing channel links from the sheet (for dedup)
export async function GET() {
    try {
        const auth = getAuth();
        const sheets = google.sheets({ version: 'v4', auth });

        const res = await sheets.spreadsheets.values.get({
            spreadsheetId: SHEET_ID,
            range: `${SHEET_NAME}!A:D`,
        });

        const rows = res.data.values || [];
        if (rows.length === 0) {
            return NextResponse.json({ channelLinks: [], channelIds: [], rows: [] });
        }

        // Find header row to detect the column for channel link
        const headers = rows[0].map((h: string) => (h || '').toString().toLowerCase().trim());
        const channelLinkCol = headers.findIndex(
            (h: string) => h.includes('channel link') || h.includes('channellink') || h.includes('channel url')
        );
        const channelIdCol = headers.findIndex(
            (h: string) => h.includes('channel id') || h.includes('channelid')
        );

        const channelLinks: string[] = [];
        const channelIds: string[] = [];

        for (let i = 1; i < rows.length; i++) {
            const row = rows[i];
            if (channelLinkCol >= 0 && row[channelLinkCol]) {
                channelLinks.push(row[channelLinkCol].toString().trim());
            }
            if (channelIdCol >= 0 && row[channelIdCol]) {
                channelIds.push(row[channelIdCol].toString().trim());
            }
        }

        return NextResponse.json({ channelLinks, channelIds, totalRows: rows.length - 1 });
    } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        return NextResponse.json({ error: `Failed to read sheet: ${message}` }, { status: 500 });
    }
}

// POST: Append new rows to the sheet
export async function POST(request: NextRequest) {
    try {
        const body = await request.json();
        const { rows } = body as {
            rows: {
                channelName: string;
                channelLink: string;
                channelId: string;
                channelCountry: string;
                channelSubscribers: number;
                channelLastUploadDate: string;
                videoLink: string;
                videoTitle: string;
                uploadDate: string;
                keyword: string;
                savedAt: string;
            }[];
        };

        if (!rows || rows.length === 0) {
            return NextResponse.json({ appended: 0 });
        }

        const auth = getAuth();
        const sheets = google.sheets({ version: 'v4', auth });

        // Server-side Deduplication: Fetch existing links
        const existing = await sheets.spreadsheets.values.get({
            spreadsheetId: SHEET_ID,
            range: `${SHEET_NAME}!A:D`,
        });

        const existingRows = existing.data.values || [];
        const existingLinks = new Set<string>();
        const existingIds = new Set<string>();
        let hasHeader = false;

        if (existingRows.length > 0) {
            hasHeader = true;
            const headers = existingRows[0].map((h: string) => (h || '').toString().toLowerCase().trim());
            const channelLinkCol = headers.findIndex((h: string) => h.includes('channel link') || h.includes('channellink') || h.includes('channel url'));
            const channelIdCol = headers.findIndex((h: string) => h.includes('channel id') || h.includes('channelid'));

            for (let i = 1; i < existingRows.length; i++) {
                if (channelLinkCol >= 0 && existingRows[i] && existingRows[i][channelLinkCol]) {
                    existingLinks.add(existingRows[i][channelLinkCol].toString().trim());
                }
                if (channelIdCol >= 0 && existingRows[i] && existingRows[i][channelIdCol]) {
                    existingIds.add(existingRows[i][channelIdCol].toString().trim());
                }
            }
        }

        // Filter out any rows that are already in the sheet (by link or ID)
        const uniqueRows = rows.filter(r => {
            const link = (r.channelLink || '').trim();
            const id = (r.channelId || '').trim();
            return !existingLinks.has(link) && (!id || !existingIds.has(id));
        });

        if (uniqueRows.length === 0) {
            return NextResponse.json({ appended: 0, message: 'All rows were duplicates' });
        }

        const valuesToAppend: string[][] = [];

        if (!hasHeader) {
            valuesToAppend.push([
                'Channel Name',
                'Channel Link',
                'Channel ID',
                'Country',
                'Subscribers',
                'Last Upload Date',
                'Video Link',
                'Video Title',
                'Upload Date',
                'Keyword',
                'Saved At',
            ]);
        }

        for (const row of uniqueRows) {
            valuesToAppend.push([
                row.channelName || '',
                row.channelLink || '',
                row.channelId || '',
                row.channelCountry || '',
                row.channelSubscribers?.toString() || '0',
                row.channelLastUploadDate || '',
                row.videoLink || '',
                row.videoTitle || '',
                row.uploadDate || '',
                row.keyword || '',
                row.savedAt || new Date().toISOString(),
            ]);
        }

        await sheets.spreadsheets.values.append({
            spreadsheetId: SHEET_ID,
            range: `${SHEET_NAME}!A1`,
            valueInputOption: 'RAW',
            requestBody: { values: valuesToAppend },
        });

        return NextResponse.json({ appended: rows.length });
    } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        return NextResponse.json({ error: `Failed to append to sheet: ${message}` }, { status: 500 });
    }
}
