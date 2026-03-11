import { NextRequest, NextResponse } from 'next/server';

interface SearchRequestBody {
  keyword: string;
  maxResults: number;
  regionCode: string;
  order: string;
  publishedAfter?: string;
  videoDuration: string;
  apiKeys: string[];
  excludeVideoIds?: string[];
  includeCountries?: string[];
  excludeCountries?: string[];
  minSubs?: number;
  maxSubs?: number;
  lastUploadWithinDays?: number;
}

interface YouTubeSearchItem {
  id: { videoId: string };
  snippet: {
    title: string;
    channelTitle: string;
    channelId: string;
    description: string;
    publishedAt: string;
    thumbnails: {
      high?: { url: string };
      medium?: { url: string };
      default?: { url: string };
    };
  };
}

interface VideoDetails {
  id: string;
  statistics?: {
    viewCount?: string;
    likeCount?: string;
    commentCount?: string;
  };
  contentDetails?: {
    duration?: string;
  };
}

interface SearchPageResult {
  items: YouTubeSearchItem[];
  nextPageToken?: string;
  error?: string;
  quotaExceeded?: boolean;
}

function parseDuration(iso: string): string {
  const match = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!match) return '0:00';
  const h = match[1] ? parseInt(match[1]) : 0;
  const m = match[2] ? parseInt(match[2]) : 0;
  const s = match[3] ? parseInt(match[3]) : 0;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${m}:${String(s).padStart(2, '0')}`;
}

function formatNumber(num: number): string {
  if (num >= 1_000_000_000) return (num / 1_000_000_000).toFixed(1) + 'B';
  if (num >= 1_000_000) return (num / 1_000_000).toFixed(1) + 'M';
  if (num >= 1_000) return (num / 1_000).toFixed(1) + 'K';
  return num.toString();
}

function getPublishedAfterDate(timeFrame: string): string | undefined {
  if (!timeFrame || timeFrame === 'any') return undefined;
  const now = new Date();
  switch (timeFrame) {
    case '1h': now.setHours(now.getHours() - 1); break;
    case '24h': now.setDate(now.getDate() - 1); break;
    case '7d': now.setDate(now.getDate() - 7); break;
    case '30d': now.setDate(now.getDate() - 30); break;
    case '90d': now.setDate(now.getDate() - 90); break;
    case '180d': now.setDate(now.getDate() - 180); break;
    case '365d': now.setFullYear(now.getFullYear() - 1); break;
    default: return undefined;
  }
  return now.toISOString();
}

// Fetch a single page of search results (max 50 per page)
async function fetchSearchPage(
  apiKey: string,
  params: {
    keyword: string;
    regionCode: string;
    order: string;
    publishedAfter?: string;
    videoDuration: string;
  },
  pageToken?: string
): Promise<SearchPageResult> {
  const searchParams = new URLSearchParams({
    part: 'snippet',
    type: 'video',
    q: params.keyword,
    maxResults: '50',
    key: apiKey,
    order: params.order || 'relevance',
  });

  if (params.regionCode) searchParams.set('regionCode', params.regionCode);
  if (params.videoDuration && params.videoDuration !== 'any') {
    searchParams.set('videoDuration', params.videoDuration);
  }
  if (params.publishedAfter) {
    searchParams.set('publishedAfter', params.publishedAfter);
  }
  if (pageToken) {
    searchParams.set('pageToken', pageToken);
  }

  const url = `https://www.googleapis.com/youtube/v3/search?${searchParams.toString()}`;

  try {
    const res = await fetch(url);
    if (res.status === 403) {
      const errorData = await res.json();
      const reason = errorData?.error?.errors?.[0]?.reason;
      if (reason === 'quotaExceeded' || reason === 'dailyLimitExceeded' || reason === 'rateLimitExceeded') {
        return { items: [], quotaExceeded: true, error: 'API key quota exceeded' };
      }
      return { items: [], error: `Forbidden: ${reason || 'unknown'}` };
    }
    if (!res.ok) {
      const errorData = await res.json().catch(() => ({}));
      return { items: [], error: `YouTube API error ${res.status}: ${errorData?.error?.message || res.statusText}` };
    }
    const json = await res.json();
    return { items: json.items || [], nextPageToken: json.nextPageToken };
  } catch (err: unknown) {
    return { items: [], error: `Network error: ${err instanceof Error ? err.message : String(err)}` };
  }
}

async function getVideoDetails(
  apiKey: string,
  videoIds: string[]
): Promise<{ data: VideoDetails[]; quotaExceeded?: boolean }> {
  if (videoIds.length === 0) return { data: [] };

  const searchParams = new URLSearchParams({
    part: 'statistics,contentDetails',
    id: videoIds.join(','),
    key: apiKey,
  });

  const url = `https://www.googleapis.com/youtube/v3/videos?${searchParams.toString()}`;

  try {
    const res = await fetch(url);
    if (res.status === 403) {
      return { data: [], quotaExceeded: true };
    }
    if (!res.ok) return { data: [] };
    const json = await res.json();
    return { data: json.items || [] };
  } catch {
    return { data: [] };
  }
}

// Batch get video details in chunks of 50, rotating keys as needed
async function batchGetVideoDetails(
  apiKeys: string[],
  startKeyIndex: number,
  videoIds: string[]
): Promise<Record<string, VideoDetails>> {
  const detailsMap: Record<string, VideoDetails> = {};
  const chunks: string[][] = [];

  for (let i = 0; i < videoIds.length; i += 50) {
    chunks.push(videoIds.slice(i, i + 50));
  }

  let currentKeyIndex = startKeyIndex;

  for (const chunk of chunks) {
    let fetched = false;
    // Try all keys from currentKeyIndex, then wrap around to try earlier keys too
    for (let attempts = 0; attempts < apiKeys.length && !fetched; attempts++) {
      const keyIdx = (currentKeyIndex + attempts) % apiKeys.length;
      const result = await getVideoDetails(apiKeys[keyIdx], chunk);
      if (result.quotaExceeded) {
        continue;
      }
      result.data.forEach(v => { detailsMap[v.id] = v; });
      currentKeyIndex = keyIdx; // Stay on this working key
      fetched = true;
    }
  }

  return detailsMap;
}

// Fetch channel details in batches of 50
async function getChannelDetails(
  apiKey: string,
  channelIds: string[]
): Promise<{ data: any[]; quotaExceeded?: boolean }> {
  if (channelIds.length === 0) return { data: [] };
  const params = new URLSearchParams({
    part: 'snippet,statistics,contentDetails',
    id: channelIds.join(','),
    key: apiKey,
  });
  try {
    const res = await fetch(`https://www.googleapis.com/youtube/v3/channels?${params.toString()}`);
    if (res.status === 403) return { data: [], quotaExceeded: true };
    if (!res.ok) return { data: [] };
    const json = await res.json();
    return { data: json.items || [] };
  } catch {
    return { data: [] };
  }
}

interface ChannelDetails { country: string; subscriberCount: number; uploadsPlaylistId: string; lastUploadDate: string; }

async function batchGetChannelDetails(
  apiKeys: string[],
  channelIds: string[]
): Promise<Record<string, ChannelDetails>> {
  const detailsMap: Record<string, ChannelDetails> = {};
  const chunks: string[][] = [];
  for (let i = 0; i < channelIds.length; i += 50) {
    chunks.push(channelIds.slice(i, i + 50));
  }
  let currentKeyIndex = 0;
  for (const chunk of chunks) {
    let fetched = false;
    for (let attempts = 0; attempts < apiKeys.length && !fetched; attempts++) {
      const keyIdx = (currentKeyIndex + attempts) % apiKeys.length;
      const result = await getChannelDetails(apiKeys[keyIdx], chunk);
      if (result.quotaExceeded) continue;
      result.data.forEach(ch => {
        detailsMap[ch.id] = {
          country: ch.snippet?.country || '',
          subscriberCount: ch.statistics?.subscriberCount ? parseInt(ch.statistics.subscriberCount) : 0,
          uploadsPlaylistId: ch.contentDetails?.relatedPlaylists?.uploads || '',
          lastUploadDate: '', // To be filled later
        };
      });
      currentKeyIndex = keyIdx;
      fetched = true;
    }
  }
  return detailsMap;
}

// Fetch the latest upload for a list of upload playlists
async function fetchLatestUpload(apiKey: string, playlistId: string): Promise<{ date: string; quotaExceeded?: boolean; error?: boolean }> {
  if (!playlistId) return { date: '' };
  const params = new URLSearchParams({ part: 'snippet', playlistId, maxResults: '1', key: apiKey });
  try {
    const res = await fetch(`https://www.googleapis.com/youtube/v3/playlistItems?${params.toString()}`);
    if (res.status === 403) return { date: '', quotaExceeded: true };
    if (!res.ok) return { date: '', error: true };
    const json = await res.json();
    if (json.items && json.items.length > 0) {
      return { date: json.items[0].snippet?.publishedAt || '' };
    }
    return { date: '' };
  } catch {
    return { date: '', error: true };
  }
}

async function populateLatestUploads(
  apiKeys: string[],
  detailsMap: Record<string, ChannelDetails>
) {
  let currentKeyIndex = 0;
  
  // To avoid hitting rate limits too hard, we run them in parallel chunks but controlled
  const channelIds = Object.keys(detailsMap).filter(id => detailsMap[id].uploadsPlaylistId);
  for (let i = 0; i < channelIds.length; i += 25) { // increased to 25 mapping batch
    const batch = channelIds.slice(i, i + 25);
    await Promise.all(batch.map(async (id) => {
      let fetched = false;
      for (let attempts = 0; attempts < apiKeys.length && !fetched; attempts++) {
        const keyIdx = (currentKeyIndex + attempts) % apiKeys.length;
        const res = await fetchLatestUpload(apiKeys[keyIdx], detailsMap[id].uploadsPlaylistId);
        if (res.quotaExceeded) continue;
        detailsMap[id].lastUploadDate = res.date;
        fetched = true;
        currentKeyIndex = keyIdx;
      }
    }));
  }
}

export async function POST(request: NextRequest) {
  try {
    const body: SearchRequestBody = await request.json();
    const { keyword, maxResults, regionCode, order, videoDuration, apiKeys } = body;

    if (!keyword || !keyword.trim()) {
      return NextResponse.json({ error: 'Keyword is required' }, { status: 400 });
    }
    if (!apiKeys || apiKeys.length === 0) {
      return NextResponse.json({ error: 'At least one API key is required' }, { status: 400 });
    }

    const cleanKeys = apiKeys.map(k => k.trim()).filter(k => k.length > 0);
    if (cleanKeys.length === 0) {
      return NextResponse.json({ error: 'No valid API keys provided' }, { status: 400 });
    }

    const desiredTotal = maxResults || 10; // No cap — fetch as many as available
    const publishedAfter = getPublishedAfterDate(body.publishedAfter || 'any');
    const searchParams = {
      keyword: keyword.trim(),
      regionCode: regionCode || '',
      order: order || 'relevance',
      publishedAfter,
      videoDuration: videoDuration || 'any',
    };

    // Pre-populate seen set with previously saved video IDs (cross-search dedup)
    const seenVideoIds = new Set<string>(body.excludeVideoIds || []);
    const allSearchResults: YouTubeSearchItem[] = [];
    let pageToken: string | undefined = undefined;
    const keyStatuses: { key: string; status: string }[] = [];
    const reportedKeys = new Set<number>();

    let pagesWithNoNewResults = 0;
    const MAX_PAGES = 200; // support up to ~10,000 results
    let totalPagesFetched = 0;

    for (let page = 0; page < MAX_PAGES; page++) {
      if (allSearchResults.length >= desiredTotal) break;

      let pageResult: SearchPageResult | null = null;
      let foundWorkingKey = false;

      // Try EVERY key for this page (round-robin)
      for (let attempt = 0; attempt < cleanKeys.length; attempt++) {
        const keyIdx = attempt;
        const maskedKey = cleanKeys[keyIdx].slice(0, 6) + '...' + cleanKeys[keyIdx].slice(-4);

        pageResult = await fetchSearchPage(cleanKeys[keyIdx], searchParams, pageToken);

        if (pageResult.quotaExceeded) {
          if (!reportedKeys.has(keyIdx)) {
            keyStatuses.push({ key: maskedKey, status: 'quota_exceeded' });
            reportedKeys.add(keyIdx);
          }
          continue;
        }
        if (pageResult.error) {
          if (!reportedKeys.has(keyIdx)) {
            keyStatuses.push({ key: maskedKey, status: `error: ${pageResult.error}` });
            reportedKeys.add(keyIdx);
          }
          continue;
        }

        // Success
        if (!reportedKeys.has(keyIdx)) {
          keyStatuses.push({ key: maskedKey, status: 'success' });
          reportedKeys.add(keyIdx);
        }
        foundWorkingKey = true;
        break;
      }

      if (!foundWorkingKey || !pageResult) {
        // All keys failed for this page
        break;
      }

      totalPagesFetched++;

      // Deduplicate: only add videos we haven't seen before
      let newVideosOnThisPage = 0;
      for (const item of pageResult.items) {
        if (!seenVideoIds.has(item.id.videoId)) {
          seenVideoIds.add(item.id.videoId);
          allSearchResults.push(item);
          newVideosOnThisPage++;
        }
      }

      // If this page returned 0 new results, YouTube might be recycling
      if (newVideosOnThisPage === 0) {
        pagesWithNoNewResults++;
        if (pagesWithNoNewResults >= 2) break; // Stop if 2 consecutive pages have no new results
      } else {
        pagesWithNoNewResults = 0;
      }

      // If no more pages available from YouTube, stop
      if (!pageResult.nextPageToken) break;
      pageToken = pageResult.nextPageToken;

      // If the page returned fewer than expected items, YouTube is running out
      if (pageResult.items.length === 0) break;
    }

    // Trim to desired count
    let trimmedResults = allSearchResults.slice(0, desiredTotal);

    // Get video details in batches of 50
    const videoIds = trimmedResults.map(item => item.id.videoId);
    const detailsMap = await batchGetVideoDetails(cleanKeys, 0, videoIds);

    // === Channel Filtering (Country, Subs, Last Upload) ===
    const includeCountries = (body.includeCountries || []).map(c => c.toUpperCase()).filter(c => c.length > 0);
    const excludeCountries = (body.excludeCountries || []).map(c => c.toUpperCase()).filter(c => c.length > 0);
    const minSubs = body.minSubs || 0;
    const maxSubs = body.maxSubs || 0;
    const lastUploadWithinDays = body.lastUploadWithinDays || 0;
    
    // We always need channel details now to append subscriber count and last upload date
    const uniqueChannelIds = [...new Set(trimmedResults.map(item => item.snippet.channelId))];
    const channelDetailsMap = await batchGetChannelDetails(cleanKeys, uniqueChannelIds);

    // If we need the exact last upload date for filtering OR just saving to the spreadsheet
    await populateLatestUploads(cleanKeys, channelDetailsMap);

    const now = new Date();

    // Filter results by channel details
    if (includeCountries.length > 0 || excludeCountries.length > 0 || minSubs > 0 || maxSubs > 0 || lastUploadWithinDays > 0) {
      trimmedResults = trimmedResults.filter(item => {
        const details = channelDetailsMap[item.snippet.channelId];
        if (!details) return true; // Keep if details completely failed to fetch

        const country = details.country.toUpperCase();
        if (includeCountries.length > 0 && !includeCountries.includes(country)) return false;
        if (excludeCountries.length > 0 && excludeCountries.includes(country)) return false;

        const subs = details.subscriberCount;
        if (minSubs > 0 && subs < minSubs) return false;
        if (maxSubs > 0 && subs > maxSubs) return false;

        if (lastUploadWithinDays > 0 && details.lastUploadDate) {
          const uploadDate = new Date(details.lastUploadDate);
          const diffDays = (now.getTime() - uploadDate.getTime()) / (1000 * 3600 * 24);
          if (diffDays > lastUploadWithinDays) return false;
        } else if (lastUploadWithinDays > 0 && !details.lastUploadDate) {
            return false; // Channel has NO uploads so definitely not within timeframe
        }

        return true;
      });
    }

    // Build final results
    const videos = trimmedResults.map(item => {
      const details = detailsMap[item.id.videoId];
      const views = details?.statistics?.viewCount ? parseInt(details.statistics.viewCount) : 0;
      const likes = details?.statistics?.likeCount ? parseInt(details.statistics.likeCount) : 0;
      const comments = details?.statistics?.commentCount ? parseInt(details.statistics.commentCount) : 0;
      const duration = details?.contentDetails?.duration ? parseDuration(details.contentDetails.duration) : 'N/A';
      const rawDuration = details?.contentDetails?.duration || '';
      
      const channelDetails = channelDetailsMap[item.snippet.channelId];
      const channelCountry = channelDetails?.country || '';
      const channelSubscribers = channelDetails?.subscriberCount || 0;
      const channelLastUploadDate = channelDetails?.lastUploadDate || '';

      return {
        videoId: item.id.videoId,
        title: item.snippet.title,
        channel: item.snippet.channelTitle,
        channelId: item.snippet.channelId,
        channelCountry,
        channelSubscribers,
        channelLastUploadDate,
        description: item.snippet.description,
        thumbnail: item.snippet.thumbnails?.high?.url || item.snippet.thumbnails?.medium?.url || item.snippet.thumbnails?.default?.url || '',
        url: `https://www.youtube.com/watch?v=${item.id.videoId}`,
        views,
        viewsFormatted: formatNumber(views),
        likes,
        likesFormatted: formatNumber(likes),
        comments,
        commentsFormatted: formatNumber(comments),
        duration,
        rawDuration,
        publishedAt: item.snippet.publishedAt,
      };
    });

    return NextResponse.json({
      results: videos,
      totalResults: videos.length,
      totalPagesFetched,
      keyStatuses,
      searchParams: {
        keyword: searchParams.keyword,
        maxResults: desiredTotal,
        regionCode: searchParams.regionCode,
        order: searchParams.order,
        videoDuration: searchParams.videoDuration,
        publishedAfter: searchParams.publishedAfter,
      },
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: `Server error: ${err instanceof Error ? err.message : String(err)}` },
      { status: 500 }
    );
  }
}
