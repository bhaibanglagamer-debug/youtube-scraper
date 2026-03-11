import { NextResponse } from 'next/server';

// ---- Key rotation ----

const API_KEYS: string[] = (process.env.YOUTUBE_API_KEYS || '')
    .split(',')
    .map(k => k.trim())
    .filter(Boolean);

// Try calling the YouTube API with automatic key rotation on quota errors
async function ytApi(endpoint: string, params: Record<string, string>): Promise<any> {
    if (API_KEYS.length === 0) throw new Error('No YouTube API keys configured.');

    let lastError: Error | null = null;

    for (const key of API_KEYS) {
        const qs = new URLSearchParams({ ...params, key }).toString();
        const res = await fetch(`https://www.googleapis.com/youtube/v3/${endpoint}?${qs}`);

        if (res.ok) return res.json();

        const errBody = await res.json().catch(() => ({}));
        const reason = errBody?.error?.errors?.[0]?.reason || '';

        // quota exceeded or key forbidden → try next key
        if (res.status === 403 && (reason === 'quotaExceeded' || reason === 'dailyLimitExceeded' || reason === 'forbidden')) {
            lastError = new Error(`Key exhausted (${reason})`);
            console.warn(`YouTube API key quota exceeded, rotating to next key...`);
            continue;
        }

        // Any other error (keyInvalid, bad request, etc.) — stop immediately
        const message = errBody?.error?.message || `YouTube API error (${res.status})`;
        throw new Error(message);
    }

    throw lastError || new Error('All YouTube API keys have exceeded their quota. Try again tomorrow.');
}

// ---- URL helpers ----

function extractVideoId(url: string): string | null {
    try {
        const parsed = new URL(url);
        const host = parsed.hostname.replace('www.', '');
        if (host === 'youtu.be') return parsed.pathname.slice(1).split('/')[0] || null;
        if (!host.includes('youtube.com')) return null;
        if (parsed.pathname === '/watch') return parsed.searchParams.get('v');
        if (parsed.pathname.startsWith('/shorts/') || parsed.pathname.startsWith('/live/')) {
            return parsed.pathname.split('/')[2] || null;
        }
        return null;
    } catch { return null; }
}

function extractChannelIdentifier(url: string): { type: 'handle' | 'id' | 'user' | 'customUrl'; value: string } | null {
    try {
        const parsed = new URL(url);
        const path = parsed.pathname;
        if (path.startsWith('/@')) return { type: 'handle', value: path.split('/')[1].slice(1) };
        if (path.startsWith('/channel/')) return { type: 'id', value: path.split('/')[2] };
        if (path.startsWith('/c/')) return { type: 'customUrl', value: path.split('/')[2] };
        if (path.startsWith('/user/')) return { type: 'user', value: path.split('/')[2] };
        return null;
    } catch { return null; }
}

type UrlType = 'video' | 'channel' | 'unknown';

function detectUrlType(url: string): UrlType {
    if (extractVideoId(url)) return 'video';
    if (extractChannelIdentifier(url)) return 'channel';
    return 'unknown';
}

// ---- YouTube API helpers ----

async function getVideoDetails(videoId: string) {
    const data = await ytApi('videos', { part: 'snippet,topicDetails', id: videoId });
    return data.items?.[0] || null;
}

async function resolveChannelId(identifier: { type: string; value: string }): Promise<string | null> {
    if (identifier.type === 'id') return identifier.value;
    const data = await ytApi('search', {
        part: 'snippet',
        q: identifier.type === 'handle' ? `@${identifier.value}` : identifier.value,
        type: 'channel',
        maxResults: '1',
    });
    return data.items?.[0]?.snippet?.channelId || null;
}

async function getChannelDetails(channelId: string) {
    const data = await ytApi('channels', {
        part: 'snippet,topicDetails,brandingSettings',
        id: channelId,
    });
    return data.items?.[0] || null;
}

async function getChannelVideos(channelId: string, maxResults = 10) {
    const data = await ytApi('search', {
        part: 'snippet',
        channelId,
        order: 'date',
        type: 'video',
        maxResults: String(maxResults),
    });
    return data.items || [];
}

async function getMultipleVideoDetails(videoIds: string[]) {
    if (videoIds.length === 0) return [];
    const data = await ytApi('videos', { part: 'snippet,topicDetails', id: videoIds.join(',') });
    return data.items || [];
}

// ---- Keyword generation ----

const STOP_WORDS = new Set([
    'a', 'an', 'and', 'are', 'as', 'at', 'be', 'but', 'by', 'for', 'if', 'in',
    'into', 'is', 'it', 'its', 'no', 'nor', 'not', 'of', 'on', 'or', 'so',
    'such', 'than', 'that', 'the', 'their', 'them', 'then', 'there', 'these',
    'they', 'this', 'to', 'was', 'were', 'will', 'with', 'you', 'your', 'i',
    'me', 'my', 'we', 'our', 'he', 'she', 'his', 'her', 'do', 'does', 'did',
    'has', 'have', 'had', 'can', 'could', 'would', 'should', 'may', 'might',
    'am', 'been', 'being', 'get', 'got', 'who', 'what', 'when', 'where',
    'why', 'how', 'which', 'from', 'about', 'all', 'also', 'just', 'like',
    'more', 'most', 'much', 'very', 'too', 'only', 'own', 'same', 'some',
    'still', 'up', 'out', 'over', 'after', 'before', 'new', 'old', 'one',
    'two', 'vs', 'official', 'video', 'full', 'using', 'use', 'make', 'made',
    'way', 'best', 'top', 'free', 'easy', 'quick', 'fast', 'must', 'know',
]);

function extractTopicKeywords(topicDetails: any): string[] {
    const categories: string[] = topicDetails?.topicCategories || [];
    return categories.map((url: string) =>
        (url.split('/').pop()?.replace(/_/g, ' ') || '').toLowerCase()
    ).filter(Boolean);
}

function parseChannelBrandingKeywords(raw: string): string[] {
    // YouTube branding keywords can be quoted phrases or bare words
    const matches = raw.match(/"[^"]+"|[^\s]+/g) || [];
    return matches.map(k => k.replace(/"/g, '').trim()).filter(k => k.length > 1);
}

function generateSmartKeywords(
    videoTags: string[],
    channelName: string,
    channelKeywords: string[],
    topics: string[],
    titles: string[]
) {
    const searchKeywords = new Set<string>();
    const cleanChannel = channelName.toLowerCase().replace(/[^a-z0-9\s]/g, '').trim();

    // 1. Channel-finding keywords
    if (cleanChannel) {
        searchKeywords.add(cleanChannel);
        searchKeywords.add(`${cleanChannel} youtube`);
        searchKeywords.add(`channels like ${cleanChannel}`);
        searchKeywords.add(`youtubers like ${cleanChannel}`);
    }

    // 2. Topic-based keywords from YouTube's topic API
    for (const topic of topics) {
        if (topic.length > 2) {
            searchKeywords.add(topic);
            searchKeywords.add(`${topic} youtube`);
            searchKeywords.add(`${topic} youtube channels`);
            searchKeywords.add(`best ${topic} channels`);
            searchKeywords.add(`${topic} tutorials`);
        }
    }

    // 3. Find recurring themes across all video tags (tags that appear on multiple videos = core niche)
    const tagFrequency = new Map<string, number>();
    for (const tag of videoTags) {
        const lower = tag.toLowerCase().trim();
        if (lower.length > 2 && !STOP_WORDS.has(lower)) {
            tagFrequency.set(lower, (tagFrequency.get(lower) || 0) + 1);
        }
    }
    const coreThemes = [...tagFrequency.entries()]
        .filter(([, count]) => count >= 2)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 15)
        .map(([tag]) => tag);

    for (const theme of coreThemes) {
        searchKeywords.add(theme);
        searchKeywords.add(`${theme} youtube`);
        searchKeywords.add(`how to ${theme}`);
    }

    // 4. Recurring 2-word concepts across titles (phrases that appear in 2+ titles = the niche)
    const phraseFrequency = new Map<string, number>();
    for (const title of titles) {
        const cleaned = title
            .toLowerCase()
            .replace(/[#@][\w]+/g, '')
            .replace(/\(.*?\)/g, '')
            .replace(/\[.*?\]/g, '')
            .replace(/[|–—]/g, ' ')
            .replace(/[^a-z0-9\s]/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
        const words = cleaned.split(' ').filter(w => w.length > 2 && !STOP_WORDS.has(w));
        for (let i = 0; i < words.length - 1; i++) {
            const phrase = `${words[i]} ${words[i + 1]}`;
            phraseFrequency.set(phrase, (phraseFrequency.get(phrase) || 0) + 1);
        }
    }
    for (const [phrase, count] of phraseFrequency) {
        if (count >= 2) searchKeywords.add(phrase);
    }

    // Unique video tags
    const uniqueTags = [...new Set(videoTags.map(t => t.toLowerCase().trim()))]
        .filter(t => t.length > 1 && t.length < 60);

    // Channel branding keywords
    const uniqueChannelKws = [...new Set(channelKeywords.map(k => k.toLowerCase().trim()))]
        .filter(k => k.length > 1 && k.length < 60);

    return {
        videoTags: uniqueTags,
        searchKeywords: [...searchKeywords].filter(s => s.length > 2 && s.length < 80),
        channelKeywords: uniqueChannelKws,
    };
}

// ---- Shared data aggregation ----

async function collectChannelData(channelId: string, extraVideoId?: string) {
    const [channelDetails, channelVideosList] = await Promise.all([
        getChannelDetails(channelId),
        getChannelVideos(channelId, 15),
    ]);

    const channelName = channelDetails?.snippet?.title || '';

    const videoIds: string[] = channelVideosList
        .map((v: any) => v.id?.videoId)
        .filter((id: any) => id && id !== extraVideoId);

    const recentVideos = await getMultipleVideoDetails(videoIds);

    const allVideoTags: string[] = [];
    const allTitles: string[] = [];
    const allTopics: string[] = extractTopicKeywords(channelDetails?.topicDetails);

    for (const rv of recentVideos) {
        if (rv.snippet?.tags) allVideoTags.push(...rv.snippet.tags);
        if (rv.snippet?.title) allTitles.push(rv.snippet.title);
        allTopics.push(...extractTopicKeywords(rv.topicDetails));
    }

    const channelKeywords = channelDetails?.brandingSettings?.channel?.keywords
        ? parseChannelBrandingKeywords(channelDetails.brandingSettings.channel.keywords)
        : [];

    return { channelName, allVideoTags, allTitles, allTopics: [...new Set(allTopics)], channelKeywords, channelDetails };
}

// ---- Route handler ----

export async function POST(request: Request) {
    try {
        const { url } = await request.json();

        if (!url || typeof url !== 'string') {
            return NextResponse.json({ error: 'URL is required.' }, { status: 400 });
        }
        if (API_KEYS.length === 0) {
            return NextResponse.json({ error: 'YouTube API keys not configured.' }, { status: 500 });
        }

        let targetUrl = url.trim();
        if (!targetUrl.startsWith('http://') && !targetUrl.startsWith('https://')) {
            targetUrl = 'https://' + targetUrl;
        }

        try {
            const parsed = new URL(targetUrl);
            const host = parsed.hostname.replace('www.', '');
            if (!host.includes('youtube.com') && host !== 'youtu.be') {
                return NextResponse.json({ error: 'Please provide a valid YouTube URL.' }, { status: 400 });
            }
        } catch {
            return NextResponse.json({ error: 'Invalid URL format.' }, { status: 400 });
        }

        const urlType = detectUrlType(targetUrl);

        // ---- VIDEO URL ----
        if (urlType === 'video') {
            const videoId = extractVideoId(targetUrl)!;
            const video = await getVideoDetails(videoId);

            if (!video) {
                return NextResponse.json({ error: 'Video not found. It may be private or deleted.' }, { status: 404 });
            }

            const videoSnippet = video.snippet;
            const channelId = videoSnippet.channelId;
            const channelData = await collectChannelData(channelId, videoId);

            // Include the input video's own data too
            const allVideoTags = [...(videoSnippet.tags || []), ...channelData.allVideoTags];
            const allTitles = [videoSnippet.title, ...channelData.allTitles];
            const allTopics = [...extractTopicKeywords(video.topicDetails), ...channelData.allTopics];

            const keywords = generateSmartKeywords(
                allVideoTags,
                channelData.channelName || videoSnippet.channelTitle,
                channelData.channelKeywords,
                [...new Set(allTopics)],
                allTitles
            );

            return NextResponse.json({
                success: true,
                type: 'video',
                title: videoSnippet.title,
                channelName: channelData.channelName || videoSnippet.channelTitle,
                description: (videoSnippet.description || '').slice(0, 300),
                category: [...new Set(allTopics)].slice(0, 3).join(', '),
                videoTags: keywords.videoTags,
                searchKeywords: keywords.searchKeywords,
                channelKeywords: keywords.channelKeywords,
            });
        }

        // ---- CHANNEL URL ----
        if (urlType === 'channel') {
            const identifier = extractChannelIdentifier(targetUrl)!;
            const channelId = await resolveChannelId(identifier);

            if (!channelId) {
                return NextResponse.json({ error: 'Channel not found. Please check the URL.' }, { status: 404 });
            }

            const channelData = await collectChannelData(channelId);

            const keywords = generateSmartKeywords(
                channelData.allVideoTags,
                channelData.channelName,
                channelData.channelKeywords,
                channelData.allTopics,
                channelData.allTitles
            );

            return NextResponse.json({
                success: true,
                type: 'video',
                title: `${channelData.channelName} — Channel Keywords`,
                channelName: channelData.channelName,
                description: (channelData.channelDetails?.snippet?.description || '').slice(0, 300),
                category: channelData.allTopics.slice(0, 3).join(', '),
                videoTags: keywords.videoTags,
                searchKeywords: keywords.searchKeywords,
                channelKeywords: keywords.channelKeywords,
            });
        }

        return NextResponse.json(
            { error: 'Could not determine URL type. Please provide a YouTube video or channel URL.' },
            { status: 400 }
        );

    } catch (error: any) {
        console.error('Error generating keywords:', error);
        return NextResponse.json({ error: error.message || 'An unexpected error occurred.' }, { status: 500 });
    }
}
