'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import styles from './page.module.css';

// ===== Types =====
interface VideoResult {
  videoId: string;
  title: string;
  channel: string;
  channelId: string;
  channelCountry?: string;
  channelSubscribers?: number;
  channelLastUploadDate?: string;
  description: string;
  thumbnail: string;
  url: string;
  views: number;
  viewsFormatted: string;
  likes: number;
  likesFormatted: string;
  comments: number;
  commentsFormatted: string;
  duration: string;
  rawDuration: string;
  publishedAt: string;
}

interface SavedEntry {
  channelName: string;
  channelLink: string;
  channelCountry: string;
  channelSubscribers: number;
  channelLastUploadDate: string;
  videoLink: string;
  videoTitle: string;
  uploadDate: string;
  keyword: string;
  videoId: string;
  savedAt: string;
}

interface KeyStatus { key: string; status: string; }
interface SearchResponse {
  results: VideoResult[];
  totalResults: number;
  totalPagesFetched: number;
  keyStatuses: KeyStatus[];
  error?: string;
}

// ===== Constants =====
const STORAGE_KEY = 'yt-scraper-saved';

const REGIONS = [
  { code: '', label: 'Any Region' },
  { code: 'US', label: '🇺🇸 United States' }, { code: 'GB', label: '🇬🇧 United Kingdom' },
  { code: 'CA', label: '🇨🇦 Canada' }, { code: 'AU', label: '🇦🇺 Australia' },
  { code: 'IN', label: '🇮🇳 India' }, { code: 'BD', label: '🇧🇩 Bangladesh' },
  { code: 'DE', label: '🇩🇪 Germany' }, { code: 'FR', label: '🇫🇷 France' },
  { code: 'JP', label: '🇯🇵 Japan' }, { code: 'KR', label: '🇰🇷 South Korea' },
  { code: 'BR', label: '🇧🇷 Brazil' }, { code: 'MX', label: '🇲🇽 Mexico' },
  { code: 'ES', label: '🇪🇸 Spain' }, { code: 'IT', label: '🇮🇹 Italy' },
  { code: 'NL', label: '🇳🇱 Netherlands' }, { code: 'SE', label: '🇸🇪 Sweden' },
  { code: 'PL', label: '🇵🇱 Poland' }, { code: 'RU', label: '🇷🇺 Russia' },
  { code: 'PH', label: '🇵🇭 Philippines' }, { code: 'ID', label: '🇮🇩 Indonesia' },
  { code: 'PK', label: '🇵🇰 Pakistan' }, { code: 'AE', label: '🇦🇪 UAE' },
  { code: 'SA', label: '🇸🇦 Saudi Arabia' }, { code: 'NG', label: '🇳🇬 Nigeria' },
  { code: 'ZA', label: '🇿🇦 South Africa' }, { code: 'TR', label: '🇹🇷 Turkey' },
  { code: 'TH', label: '🇹🇭 Thailand' }, { code: 'VN', label: '🇻🇳 Vietnam' },
  { code: 'MY', label: '🇲🇾 Malaysia' }, { code: 'SG', label: '🇸🇬 Singapore' },
  { code: 'NZ', label: '🇳🇿 New Zealand' },
];
const SORT_OPTIONS = [
  { value: 'relevance', label: 'Relevance' }, { value: 'date', label: 'Upload Date' },
  { value: 'viewCount', label: 'View Count' }, { value: 'rating', label: 'Rating' },
  { value: 'title', label: 'Title (A-Z)' },
];
const TIME_FRAMES = [
  { value: 'any', label: 'Any Time' }, { value: '1h', label: 'Last Hour' },
  { value: '24h', label: 'Last 24 Hours' }, { value: '7d', label: 'Last 7 Days' },
  { value: '30d', label: 'Last 30 Days' }, { value: '90d', label: 'Last 90 Days' },
  { value: '180d', label: 'Last 6 Months' }, { value: '365d', label: 'Last Year' },
];
const DURATIONS = [
  { value: 'any', label: 'Any Duration' }, { value: 'short', label: 'Short (< 4 min)' },
  { value: 'medium', label: 'Medium (4-20 min)' }, { value: 'long', label: 'Long (> 20 min)' },
];

// ===== Helpers =====
function formatNumber(num: number): string {
  if (num >= 1e6) return (num / 1e6).toFixed(1).replace(/\.0$/, '') + 'M';
  if (num >= 1e3) return (num / 1e3).toFixed(1).replace(/\.0$/, '') + 'K';
  return num.toString();
}
function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}
function loadSaved(): SavedEntry[] {
  if (typeof window === 'undefined') return [];
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]'); } catch { return []; }
}
function persistSaved(entries: SavedEntry[]) { localStorage.setItem(STORAGE_KEY, JSON.stringify(entries)); }

// ===== SVG Icons =====
function SearchIcon() { return (<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" /></svg>); }
function EyeIcon() { return (<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0" /><circle cx="12" cy="12" r="3" /></svg>); }
function EyeOffIcon() { return (<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49" /><path d="M14.084 14.158a3 3 0 0 1-4.242-4.242" /><path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143" /><path d="m2 2 20 20" /></svg>); }
function ThumbsUpIcon() { return (<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M7 10v12" /><path d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88" /></svg>); }
function CommentIcon() { return (<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M7.9 20A9 9 0 1 0 4 16.1L2 22z" /></svg>); }
function DownloadIcon() { return (<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" x2="12" y1="15" y2="3" /></svg>); }
function PlayIcon() { return (<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>); }
function FilterIcon() { return (<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" /></svg>); }
function KeyIcon() { return (<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m15.5 7.5 2.3 2.3a1 1 0 0 0 1.4 0l2.1-2.1a1 1 0 0 0 0-1.4L19 4" /><path d="m21 2-9.6 9.6" /><circle cx="7.5" cy="15.5" r="5.5" /></svg>); }
function VideoOffIcon() { return (<svg xmlns="http://www.w3.org/2000/svg" width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M10.66 6H14a2 2 0 0 1 2 2v2.5l5.248-3.062A.5.5 0 0 1 22 7.87v8.196" /><path d="M16 16a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h2" /><path d="m2 2 20 20" /></svg>); }
function SaveIcon() { return (<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" /><polyline points="17 21 17 13 7 13 7 21" /><polyline points="7 3 7 8 15 8" /></svg>); }
function TrashIcon() { return (<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 6h18" /><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" /><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" /></svg>); }
function ListIcon() { return (<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="8" x2="21" y1="6" y2="6" /><line x1="8" x2="21" y1="12" y2="12" /><line x1="8" x2="21" y1="18" y2="18" /><line x1="3" x2="3.01" y1="6" y2="6" /><line x1="3" x2="3.01" y1="12" y2="12" /><line x1="3" x2="3.01" y1="18" y2="18" /></svg>); }
function BoltIcon() { return (<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z" /></svg>); }
function StopIcon() { return (<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" /></svg>); }

// ===== Main Component =====
export default function YouTubeScraperPage() {
  const [activeTab, setActiveTab] = useState<'search' | 'bulk' | 'saved'>('search');

  // === Google Sheets Sync State ===
  const [sheetsChannelLinks, setSheetsChannelLinks] = useState<Set<string>>(new Set());
  const [syncStatus, setSyncStatus] = useState<'idle' | 'syncing' | 'synced' | 'error'>('idle');
  const [syncMessage, setSyncMessage] = useState('');

  // === Single Search State ===
  const [keyword, setKeyword] = useState('');
  const [maxResults, setMaxResults] = useState(100);
  const [regionCode, setRegionCode] = useState('');
  const [order, setOrder] = useState('relevance');
  const [timeFrame, setTimeFrame] = useState('any');
  const [videoDuration, setVideoDuration] = useState('any');
  const [apiKeysText, setApiKeysText] = useState('');
  const [showApiKeys, setShowApiKeys] = useState(false);
  const [channelFilterMode, setChannelFilterMode] = useState<'off' | 'include' | 'exclude'>('off');
  const [channelCountryFilter, setChannelCountryFilter] = useState('');
  const [minSubs, setMinSubs] = useState<number | ''>('');
  const [maxSubs, setMaxSubs] = useState<number | ''>('');
  const [lastUploadDays, setLastUploadDays] = useState<number | ''>('');
  const [results, setResults] = useState<VideoResult[]>([]);
  const [keyStatuses, setKeyStatuses] = useState<KeyStatus[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [searched, setSearched] = useState(false);
  const [pagesFetched, setPagesFetched] = useState(0);
  const abortRef = useRef<AbortController | null>(null);
  const searchCountRef = useRef(0);

  // === Bulk Search State ===
  const [bulkKeywords, setBulkKeywords] = useState('');
  const [bulkMaxResults, setBulkMaxResults] = useState(100);
  const [bulkRepeat, setBulkRepeat] = useState(1);
  const [bulkRegion, setBulkRegion] = useState('');
  const [bulkOrder, setBulkOrder] = useState('relevance');
  const [bulkTimeFrame, setBulkTimeFrame] = useState('any');
  const [bulkDuration, setBulkDuration] = useState('any');
  const [bulkApiKeys, setBulkApiKeys] = useState('');
  const [showBulkApiKeys, setShowBulkApiKeys] = useState(false);
  const [bulkChannelFilterMode, setBulkChannelFilterMode] = useState<'off' | 'include' | 'exclude'>('off');
  const [bulkChannelCountryFilter, setBulkChannelCountryFilter] = useState('');
  const [bulkMinSubs, setBulkMinSubs] = useState<number | ''>('');
  const [bulkMaxSubs, setBulkMaxSubs] = useState<number | ''>('');
  const [bulkLastUploadDays, setBulkLastUploadDays] = useState<number | ''>('');
  const [bulkRunning, setBulkRunning] = useState(false);
  const [bulkProgress, setBulkProgress] = useState({ current: 0, total: 0, keyword: '', round: 0, totalRounds: 0, newVideos: 0, totalSaved: 0 });
  const [bulkLog, setBulkLog] = useState<string[]>([]);
  const bulkAbortRef = useRef(false);

  // === Saved Results State ===
  const [savedEntries, setSavedEntries] = useState<SavedEntry[]>([]);
  const [selectedKeywords, setSelectedKeywords] = useState<Set<string>>(new Set());
  const [savedSearchText, setSavedSearchText] = useState('');
  const [savedCountryFilter, setSavedCountryFilter] = useState('');
  const [savedMinSubs, setSavedMinSubs] = useState<number | ''>('');
  const [savedMaxSubs, setSavedMaxSubs] = useState<number | ''>('');
  const [savedLastUploadDays, setSavedLastUploadDays] = useState<number | ''>('');

  useEffect(() => { setSavedEntries(loadSaved()); }, []);

  // Load Google Sheets channel links on mount for dedup
  useEffect(() => {
    async function loadSheetsLinks() {
      setSyncStatus('syncing');
      setSyncMessage('Loading channels from Google Sheets...');
      try {
        const res = await fetch('/api/sheets-sync');
        const data = await res.json();
        if (data.error) {
          setSyncStatus('error');
          setSyncMessage(`Sheet error: ${data.error}`);
          return;
        }
        const links = new Set<string>([
          ...(data.channelLinks || []),
          ...(data.channelIds || []).map((id: string) => `https://www.youtube.com/channel/${id}`),
        ]);
        setSheetsChannelLinks(links);
        setSyncStatus('synced');
        setSyncMessage(`✅ Loaded ${data.totalRows || 0} channels from Google Sheets`);
      } catch (err) {
        setSyncStatus('error');
        setSyncMessage('Could not connect to Google Sheets');
      }
    }
    loadSheetsLinks();
  }, []);

  const keyCount = apiKeysText.split('\n').map(k => k.trim()).filter(k => k.length > 0).length;
  const bulkKeyCount = bulkApiKeys.split('\n').map(k => k.trim()).filter(k => k.length > 0).length;
  const savedVideoIds = new Set(savedEntries.map(e => e.videoId));

  // ===== Single Search =====
  async function handleSearch() {
    if (!keyword.trim()) { setError('Please enter a search keyword'); return; }
    if (keyCount === 0) { setError('Please enter at least one API key'); return; }
    if (abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const thisSearchId = ++searchCountRef.current;
    setLoading(true); setError(''); setResults([]); setKeyStatuses([]); setSearched(true); setPagesFetched(0);
    try {
      const apiKeys = apiKeysText.split('\n').map(k => k.trim()).filter(k => k.length > 0);
      const countryList = channelCountryFilter.split(',').map(c => c.trim().toUpperCase()).filter(c => c.length > 0);
      const res = await fetch('/api/youtube-search', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: controller.signal,
        body: JSON.stringify({
          keyword: keyword.trim(), maxResults, regionCode, order, publishedAfter: timeFrame, videoDuration, apiKeys, excludeVideoIds: Array.from(savedVideoIds),
          ...(channelFilterMode === 'include' && countryList.length > 0 ? { includeCountries: countryList } : {}),
          ...(channelFilterMode === 'exclude' && countryList.length > 0 ? { excludeCountries: countryList } : {}),
          ...(minSubs !== '' ? { minSubs } : {}),
          ...(maxSubs !== '' ? { maxSubs } : {}),
          ...(lastUploadDays !== '' ? { lastUploadWithinDays: lastUploadDays } : {}),
        }),
      });
      if (thisSearchId !== searchCountRef.current) return;
      const data: SearchResponse = await res.json();
      if (data.keyStatuses) setKeyStatuses(data.keyStatuses);
      if (data.totalPagesFetched) setPagesFetched(data.totalPagesFetched);
      if (!res.ok) { setError(data.error || `Failed ${res.status}`); return; }
      setResults(data.results || []);
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setError(`Network error: ${err instanceof Error ? err.message : String(err)}`);
    } finally { if (thisSearchId === searchCountRef.current) setLoading(false); }
  }

  async function saveAllResults() {
    if (results.length === 0) return;
    const currentIds = new Set(savedEntries.map(e => e.videoId));
    const newEntries: SavedEntry[] = [];
    for (const v of results) {
      if (!currentIds.has(v.videoId)) {
        newEntries.push({ channelName: v.channel, channelLink: `https://www.youtube.com/channel/${v.channelId}`, channelCountry: v.channelCountry || '', channelSubscribers: v.channelSubscribers || 0, channelLastUploadDate: v.channelLastUploadDate || '', videoLink: v.url, videoTitle: v.title, uploadDate: v.publishedAt, keyword: keyword.trim(), videoId: v.videoId, savedAt: new Date().toISOString() });
        currentIds.add(v.videoId);
      }
    }
    if (newEntries.length === 0) { setError('All results already saved!'); return; }
    const updated = [...savedEntries, ...newEntries];
    setSavedEntries(updated); persistSaved(updated); setResults([]); setSearched(false); setActiveTab('saved');
    // Sync new entries to Google Sheets (filter out channels already in sheet)
    const entriesToSync = newEntries.filter(e => !sheetsChannelLinks.has(e.channelLink));
    if (entriesToSync.length > 0) {
      setSyncStatus('syncing');
      setSyncMessage(`Syncing ${entriesToSync.length} new channels to Google Sheets...`);
      try {
        const res = await fetch('/api/sheets-sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ rows: entriesToSync.map(e => ({ ...e, channelId: e.channelLink.split('/channel/')[1] || '' })) }),
        });
        const data = await res.json();
        if (data.error) throw new Error(data.error);
        const newLinks = new Set(sheetsChannelLinks);
        entriesToSync.forEach(e => newLinks.add(e.channelLink));
        setSheetsChannelLinks(newLinks);
        setSyncStatus('synced');
        setSyncMessage(data.appended > 0 ? `✅ Synced ${data.appended} new channel${data.appended !== 1 ? 's' : ''} to Google Sheets` : `✅ Channels already in Google Sheets (0 added)`);
      } catch (err) {
        setSyncStatus('error');
        setSyncMessage(`Sheet sync failed: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
  }

  // ===== Bulk Search =====
  const doSingleBulkSearch = useCallback(async (kw: string, apiKeys: string[], currentSavedIds: Set<string>): Promise<{ newEntries: SavedEntry[]; error?: string }> => {
    try {
      const bulkCountryList = bulkChannelCountryFilter.split(',').map(c => c.trim().toUpperCase()).filter(c => c.length > 0);
      const res = await fetch('/api/youtube-search', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          keyword: kw, maxResults: bulkMaxResults, regionCode: bulkRegion, order: bulkOrder,
          publishedAfter: bulkTimeFrame, videoDuration: bulkDuration, apiKeys,
          excludeVideoIds: Array.from(currentSavedIds),
          ...(bulkChannelFilterMode === 'include' && bulkCountryList.length > 0 ? { includeCountries: bulkCountryList } : {}),
          ...(bulkChannelFilterMode === 'exclude' && bulkCountryList.length > 0 ? { excludeCountries: bulkCountryList } : {}),
          ...(bulkMinSubs !== '' ? { minSubs: bulkMinSubs } : {}),
          ...(bulkMaxSubs !== '' ? { maxSubs: bulkMaxSubs } : {}),
          ...(bulkLastUploadDays !== '' ? { lastUploadWithinDays: bulkLastUploadDays } : {}),
        }),
      });
      const data: SearchResponse = await res.json();
      if (!res.ok) return { newEntries: [], error: data.error || `Failed ${res.status}` };
      const newEntries: SavedEntry[] = [];
      for (const v of (data.results || [])) {
        if (!currentSavedIds.has(v.videoId)) {
          newEntries.push({ channelName: v.channel, channelLink: `https://www.youtube.com/channel/${v.channelId}`, channelCountry: v.channelCountry || '', channelSubscribers: v.channelSubscribers || 0, channelLastUploadDate: v.channelLastUploadDate || '', videoLink: v.url, videoTitle: v.title, uploadDate: v.publishedAt, keyword: kw, videoId: v.videoId, savedAt: new Date().toISOString() });
          currentSavedIds.add(v.videoId);
        }
      }
      return { newEntries };
    } catch (err: unknown) {
      return { newEntries: [], error: err instanceof Error ? err.message : String(err) };
    }
  }, [bulkMaxResults, bulkRegion, bulkOrder, bulkTimeFrame, bulkDuration, bulkChannelFilterMode, bulkChannelCountryFilter, bulkMinSubs, bulkMaxSubs, bulkLastUploadDays]);

  async function startBulkSearch() {
    const keywords = bulkKeywords.split('\n').map(k => k.trim()).filter(k => k.length > 0);
    const apiKeys = bulkApiKeys.split('\n').map(k => k.trim()).filter(k => k.length > 0);
    if (keywords.length === 0) { setBulkLog(['❌ No keywords provided']); return; }
    if (apiKeys.length === 0) { setBulkLog(['❌ No API keys provided']); return; }

    bulkAbortRef.current = false;
    setBulkRunning(true);
    setBulkLog([`🚀 Starting bulk search: ${keywords.length} keyword${keywords.length > 1 ? 's' : ''} × ${bulkRepeat} round${bulkRepeat > 1 ? 's' : ''}`]);

    const totalOps = keywords.length * bulkRepeat;
    let completedOps = 0;
    let totalNewVideos = 0;

    // Use a mutable ref to track all saved IDs across the bulk run
    let runningEntries = [...savedEntries];
    const runningIds = new Set(runningEntries.map(e => e.videoId));
    const runningSheetLinks = new Set(sheetsChannelLinks);

    for (let round = 0; round < bulkRepeat; round++) {
      if (bulkAbortRef.current) { setBulkLog(prev => [...prev, '⏹️ Bulk search stopped by user']); break; }

      for (const kw of keywords) {
        if (bulkAbortRef.current) break;

        completedOps++;
        setBulkProgress({ current: completedOps, total: totalOps, keyword: kw, round: round + 1, totalRounds: bulkRepeat, newVideos: 0, totalSaved: runningEntries.length });
        setBulkLog(prev => [...prev, `🔍 [Round ${round + 1}/${bulkRepeat}] Searching "${kw}"...`]);

        const result = await doSingleBulkSearch(kw, apiKeys, runningIds);

        if (result.error) {
          setBulkLog(prev => [...prev, `  ⚠️ Error: ${result.error}`]);
        } else {
          const count = result.newEntries.length;
          totalNewVideos += count;
          if (count > 0) {
            runningEntries = [...runningEntries, ...result.newEntries];
            // Save to localStorage after each keyword
            setSavedEntries([...runningEntries]);
            persistSaved(runningEntries);
            // Sync new entries to Google Sheets
            const entriesToSync = result.newEntries.filter(e => !runningSheetLinks.has(e.channelLink));
            if (entriesToSync.length > 0) {
              try {
                setSyncStatus('syncing');
                setSyncMessage(`Syncing ${entriesToSync.length} channels to Sheets...`);
                const res = await fetch('/api/sheets-sync', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ rows: entriesToSync.map(e => ({ ...e, channelId: e.channelLink.split('/channel/')[1] || '' })) }),
                });
                const data = await res.json();
                if (data.error) throw new Error(data.error);
                entriesToSync.forEach(e => runningSheetLinks.add(e.channelLink));
                setSheetsChannelLinks(new Set(runningSheetLinks));
                setSyncStatus('synced');
                setSyncMessage(data.appended > 0 ? `✅ Synced ${data.appended} channel${data.appended !== 1 ? 's' : ''} to Google Sheets` : `✅ Channels already in Google Sheets (0 added)`);
              } catch {
                setSyncStatus('error');
                setSyncMessage('Sheet sync failed for bulk batch');
              }
            }
          }
          setBulkLog(prev => [...prev, `  ✅ Found ${count} new video${count !== 1 ? 's' : ''} (total saved: ${runningEntries.length})`]);
          setBulkProgress(prev => ({ ...prev, newVideos: count, totalSaved: runningEntries.length }));
        }
      }
    }

    setBulkRunning(false);
    setSavedEntries([...runningEntries]);
    setBulkLog(prev => [...prev, `\n🎉 Bulk search complete! Added ${totalNewVideos} new video${totalNewVideos !== 1 ? 's' : ''}. Total saved: ${runningEntries.length}`]);
  }

  function stopBulkSearch() { bulkAbortRef.current = true; }

  // ===== Saved Results =====
  function deleteSavedEntry(videoId: string) { const u = savedEntries.filter(e => e.videoId !== videoId); setSavedEntries(u); persistSaved(u); }
  function clearAllSaved() { setSavedEntries([]); persistSaved([]); setSelectedKeywords(new Set()); }
  function clearByKeyword(kw: string) { const u = savedEntries.filter(e => e.keyword !== kw); setSavedEntries(u); persistSaved(u); setSelectedKeywords(prev => { const n = new Set(prev); n.delete(kw); return n; }); }
  function clearSelectedKeywords() {
    const kws = selectedKeywords;
    const u = savedEntries.filter(e => !kws.has(e.keyword));
    setSavedEntries(u); persistSaved(u); setSelectedKeywords(new Set());
  }
  function toggleKeyword(kw: string) {
    setSelectedKeywords(prev => { const n = new Set(prev); if (n.has(kw)) n.delete(kw); else n.add(kw); return n; });
  }
  function selectAllKeywords() { setSelectedKeywords(new Set(savedKeywords)); }
  function deselectAllKeywords() { setSelectedKeywords(new Set()); }

  // ===== Export =====
  function sanitizeName(str: string) { return str.replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 50); }

  function exportSearchCSV() {
    if (results.length === 0) return;
    const h = ['Channel Name', 'Channel Link', 'Video Link', 'Upload Date', 'Keyword', 'Video Title', 'Views', 'Likes', 'Duration'];
    const r = results.map(v => [`"${v.channel.replace(/"/g, '""')}"`, `https://www.youtube.com/channel/${v.channelId}`, v.url, v.publishedAt, `"${keyword.trim().replace(/"/g, '""')}"`, `"${v.title.replace(/"/g, '""')}"`, v.views, v.likes, v.duration]);
    downloadFile([h.join(','), ...r.map(x => x.join(','))].join('\n'), `youtube-${sanitizeName(keyword)}.csv`, 'text/csv');
  }
  function exportSearchJSON() {
    if (results.length === 0) return;
    downloadFile(JSON.stringify(results, null, 2), `youtube-${sanitizeName(keyword)}.json`, 'application/json');
  }
  function exportSavedCSV() {
    const e = filteredSaved; if (e.length === 0) return;
    const h = ['Channel Name', 'Channel Link', 'Country', 'Subscribers', 'Last Upload', 'Video Link', 'Upload Date', 'Keyword'];
    const r = e.map(x => [`"${x.channelName.replace(/"/g, '""')}"`, x.channelLink || '', x.channelCountry || '', x.channelSubscribers || 0, x.channelLastUploadDate || '', x.videoLink, x.uploadDate, `"${x.keyword.replace(/"/g, '""')}"`]);
    const suffix = selectedKeywords.size > 0 ? '-' + sanitizeName(Array.from(selectedKeywords).join('_')) : '';
    downloadFile([h.join(','), ...r.map(x => x.join(','))].join('\n'), `youtube-saved${suffix}.csv`, 'text/csv');
  }
  async function downloadFile(content: string, filename: string, type: string) {
    try {
      // 1. Try Native File System API (Opens Windows "Save As" menu)
      if ('showSaveFilePicker' in window) {
        const handle = await (window as any).showSaveFilePicker({
          suggestedName: filename,
          types: [{
            description: type === 'text/csv' ? 'CSV File' : 'JSON File',
            accept: { [type]: type === 'text/csv' ? ['.csv'] : ['.json'] },
          }],
        });
        const writable = await handle.createWritable();
        if (type === 'text/csv') await writable.write(new Uint8Array([0xEF, 0xBB, 0xBF])); // BOM
        await writable.write(content);
        await writable.close();
        return;
      }
    } catch (err: any) {
      if (err.name === 'AbortError') return; // User cancelled
      console.error('File picker failed, falling back to anchor:', err);
    }

    // 2. Stable Anchor Fallback
    const bom = new Uint8Array([0xEF, 0xBB, 0xBF]);
    const blob = new Blob([type === 'text/csv' ? bom : '', content], { type: `${type};charset=utf-8` });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.style.display = 'none';
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    // Wait longer before cleanup so Windows Chrome doesn't race condition the download attribute
    setTimeout(() => {
      if (document.body.contains(a)) document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 2000);
  }

  const savedKeywords = [...new Set(savedEntries.map(e => e.keyword))];
  const filteredSaved = savedEntries.filter(e => {
    const matchesChips = selectedKeywords.size === 0 || selectedKeywords.has(e.keyword);
    const matchesSearch = !savedSearchText || e.keyword.toLowerCase().includes(savedSearchText.toLowerCase()) || e.channelName.toLowerCase().includes(savedSearchText.toLowerCase());
    const matchesCountry = !savedCountryFilter || (e.channelCountry || '').toUpperCase() === savedCountryFilter.trim().toUpperCase();

    let matchesStats = true;
    if (savedMinSubs !== '' && (e.channelSubscribers || 0) < savedMinSubs) matchesStats = false;
    if (savedMaxSubs !== '' && (e.channelSubscribers || 0) > savedMaxSubs) matchesStats = false;
    if (savedLastUploadDays !== '') {
      if (!e.channelLastUploadDate) matchesStats = false;
      else {
        const uploadDate = new Date(e.channelLastUploadDate);
        const diffDays = (new Date().getTime() - uploadDate.getTime()) / (1000 * 3600 * 24);
        if (diffDays > savedLastUploadDays) matchesStats = false;
      }
    }

    return matchesChips && matchesSearch && matchesCountry && matchesStats;
  });

  return (
    <div className={styles.page}>
      <div className={styles.bgGlow} />
      <header className={styles.header}>
        <div className={styles.logoRow}><div className={styles.ytIcon}><PlayIcon /></div><h1>YouTube Scraper</h1></div>
        <p className={styles.subtitle}>Search YouTube with advanced filters, bulk search multiple keywords, and save results.</p>
        {syncMessage && (
          <div style={{
            marginTop: '8px',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            fontSize: '12px',
            padding: '4px 12px',
            borderRadius: '20px',
            background: syncStatus === 'synced' ? 'rgba(34,197,94,0.1)' : syncStatus === 'error' ? 'rgba(239,68,68,0.1)' : 'rgba(99,102,241,0.1)',
            color: syncStatus === 'synced' ? '#4ade80' : syncStatus === 'error' ? '#f87171' : '#a5b4fc',
            border: `1px solid ${syncStatus === 'synced' ? 'rgba(34,197,94,0.3)' : syncStatus === 'error' ? 'rgba(239,68,68,0.3)' : 'rgba(99,102,241,0.3)'}`,
          }}>
            {syncStatus === 'syncing' && <span style={{ display: 'inline-block', width: '8px', height: '8px', borderRadius: '50%', background: '#a5b4fc', animation: 'pulse 1s infinite' }} />}
            📊 {syncMessage}
          </div>
        )}
      </header>

      <div className={styles.container}>
        {/* Tabs */}
        <div className={styles.tabs}>
          <button className={`${styles.tab} ${activeTab === 'search' ? styles.tabActive : ''}`} onClick={() => setActiveTab('search')}>
            <SearchIcon /> Search
          </button>
          <button className={`${styles.tab} ${activeTab === 'bulk' ? styles.tabActive : ''}`} onClick={() => setActiveTab('bulk')}>
            <BoltIcon /> Bulk Search
            {bulkRunning && <span className={styles.tabBadgeLive}>LIVE</span>}
          </button>
          <button className={`${styles.tab} ${activeTab === 'saved' ? styles.tabActive : ''}`} onClick={() => setActiveTab('saved')}>
            <ListIcon /> Saved
            {savedEntries.length > 0 && <span className={styles.tabBadge}>{savedEntries.length}</span>}
          </button>
        </div>

        {/* ===== SEARCH TAB ===== */}
        {activeTab === 'search' && (
          <>
            <div className={styles.searchPanel}>
              <div className={styles.panelTitle}><SearchIcon /> Search Query</div>
              <div className={styles.keywordRow}>
                <input id="keyword-input" type="text" className={styles.keywordInput} placeholder="Enter your search keyword..." value={keyword} onChange={e => setKeyword(e.target.value)} onKeyDown={e => e.key === 'Enter' && handleSearch()} />
              </div>
              <div className={styles.panelTitle}><FilterIcon /> Filters</div>
              <div className={styles.filtersGrid}>
                <div className={styles.filterGroup}><label>Results Count</label><input type="number" min={1} value={maxResults} onChange={e => setMaxResults(Math.max(1, parseInt(e.target.value) || 1))} /></div>
                <div className={styles.filterGroup}><label>Region</label><select value={regionCode} onChange={e => setRegionCode(e.target.value)}>{REGIONS.map(r => <option key={r.code} value={r.code}>{r.label}</option>)}</select></div>
                <div className={styles.filterGroup}><label>Sort By</label><select value={order} onChange={e => setOrder(e.target.value)}>{SORT_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}</select></div>
                <div className={styles.filterGroup}><label>Time Frame</label><select value={timeFrame} onChange={e => setTimeFrame(e.target.value)}>{TIME_FRAMES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}</select></div>
                <div className={styles.filterGroup}><label>Video Duration</label><select value={videoDuration} onChange={e => setVideoDuration(e.target.value)}>{DURATIONS.map(d => <option key={d.value} value={d.value}>{d.label}</option>)}</select></div>
              </div>

              {/* Channel Country Filter */}
              <div className={styles.countryFilterSection}>
                <div className={styles.panelTitle}>🌍 Channel Country Filter</div>
                <div className={styles.countryFilterRow}>
                  <div className={styles.filterGroup}>
                    <label>Filter Mode</label>
                    <select value={channelFilterMode} onChange={e => setChannelFilterMode(e.target.value as 'off' | 'include' | 'exclude')}>
                      <option value="off">Off</option>
                      <option value="include">Include Only</option>
                      <option value="exclude">Exclude</option>
                    </select>
                  </div>
                  {channelFilterMode !== 'off' && (
                    <div className={styles.countryInput}>
                      <label className={styles.countryLabel}>
                        {channelFilterMode === 'include' ? 'Only show channels from:' : 'Hide channels from:'}
                      </label>
                      <input
                        type="text"
                        className={styles.keywordInput}
                        placeholder="US, GB, IN, BD (comma-separated country codes)"
                        value={channelCountryFilter}
                        onChange={e => setChannelCountryFilter(e.target.value)}
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* Channel Stats Filter */}
              <div className={styles.countryFilterSection}>
                <div className={styles.panelTitle}>📊 Channel Stats Filter</div>
                <div className={styles.filtersGrid}>
                  <div className={styles.filterGroup}>
                    <label>Min Subscribers</label>
                    <input type="number" min={0} placeholder="e.g. 1000" value={minSubs} onChange={e => setMinSubs(e.target.value === '' ? '' : Math.max(0, parseInt(e.target.value)))} />
                  </div>
                  <div className={styles.filterGroup}>
                    <label>Max Subscribers</label>
                    <input type="number" min={0} placeholder="e.g. 100000" value={maxSubs} onChange={e => setMaxSubs(e.target.value === '' ? '' : Math.max(0, parseInt(e.target.value)))} />
                  </div>
                  <div className={styles.filterGroup}>
                    <label>Last Upload Within (Days)</label>
                    <input type="number" min={0} placeholder="e.g. 30" value={lastUploadDays} onChange={e => setLastUploadDays(e.target.value === '' ? '' : Math.max(0, parseInt(e.target.value)))} />
                  </div>
                </div>
              </div>

              <div className={styles.apiKeysSection}>
                <div className={styles.panelTitle}><KeyIcon /> API Keys</div>
                <div className={styles.apiKeysHeader}>
                  <div className={styles.apiKeysLabelGroup}>
                    <span className={styles.apiKeysLabel}>One key per line</span>
                    <button className={styles.visibilityBtn} onClick={() => setShowApiKeys(!showApiKeys)} title={showApiKeys ? "Hide keys" : "Show keys"}>
                      {showApiKeys ? <EyeOffIcon /> : <EyeIcon />} {showApiKeys ? "Hide" : "Show"}
                    </button>
                  </div>
                  <span className={styles.keyCount}>{keyCount} key{keyCount !== 1 ? 's' : ''}</span>
                </div>
                <textarea id="api-keys-input" className={`${styles.apiKeysInput} ${!showApiKeys ? styles.apiKeysInputHidden : ''}`} placeholder="AIzaSyXXXXXXXXXXXXXXXXXXXXXXXXXXXXX" value={apiKeysText} onChange={e => setApiKeysText(e.target.value)} spellCheck={false} />
              </div>
              {savedEntries.length > 0 && <div className={styles.dedupNotice}>🛡️ <strong>{savedEntries.length}</strong> saved video{savedEntries.length !== 1 ? 's' : ''} will be excluded</div>}
              <div className={styles.searchActions}>
                <button className={styles.searchBtn} onClick={handleSearch} disabled={loading}>
                  {loading ? (<><div className={styles.spinner} /> Searching...</>) : (<><SearchIcon /> Search YouTube</>)}
                </button>
                {results.length > 0 && (<>
                  <button className={styles.saveBtn} onClick={saveAllResults}><SaveIcon /> Save All ({results.length})</button>
                  <button className={styles.downloadBtn} onClick={exportSearchCSV}><DownloadIcon /> CSV</button>
                  <button className={styles.downloadBtn} onClick={exportSearchJSON}><DownloadIcon /> JSON</button>
                </>)}
              </div>
            </div>

            {loading && <div className={`${styles.statusBar} ${styles.statusLoading}`}><div className={styles.spinner} />Searching YouTube...</div>}
            {error && <div className={`${styles.statusBar} ${styles.statusError}`}>⚠️ {error}</div>}
            {!loading && !error && results.length > 0 && (
              <div className={`${styles.statusBar} ${styles.statusSuccess}`}>✅ Found <strong>{results.length}</strong> new video{results.length !== 1 ? 's' : ''} {pagesFetched > 0 && <span style={{ opacity: 0.7 }}>({pagesFetched} pages)</span>}</div>
            )}
            {keyStatuses.length > 0 && <div className={styles.keyStatuses}>{keyStatuses.map((ks, i) => (
              <div key={i} className={`${styles.keyPill} ${ks.status === 'success' ? styles.keyPillSuccess : styles.keyPillFailed}`}>
                <span className={styles.keyDot} />{ks.key} — {ks.status === 'success' ? '✓' : ks.status === 'quota_exceeded' ? 'Quota' : ks.status}
              </div>
            ))}</div>}

            {results.length > 0 && (() => {
              // Build sets for dedup checking
              const localChannelLinks = new Set(savedEntries.map(e => e.channelLink));
              const dupInLocal = results.filter(v => localChannelLinks.has(`https://www.youtube.com/channel/${v.channelId}`));
              const dupInSheets = results.filter(v => !localChannelLinks.has(`https://www.youtube.com/channel/${v.channelId}`) && sheetsChannelLinks.has(`https://www.youtube.com/channel/${v.channelId}`));
              const trulyNew = results.filter(v => !localChannelLinks.has(`https://www.youtube.com/channel/${v.channelId}`) && !sheetsChannelLinks.has(`https://www.youtube.com/channel/${v.channelId}`));
              return (
                <>
                  <div className={styles.resultsHeader}>
                    <div className={styles.resultsCount}>
                      <span>{results.length}</span> videos &nbsp;
                      <span style={{ fontSize: '0.8rem', fontWeight: 400, display: 'inline-flex', gap: '10px', flexWrap: 'wrap' }}>
                        {trulyNew.length > 0 && <span style={{ color: '#4ade80' }}>✦ {trulyNew.length} new</span>}
                        {dupInLocal.length > 0 && <span style={{ color: '#fb923c' }}>⬤ {dupInLocal.length} in local</span>}
                        {dupInSheets.length > 0 && <span style={{ color: '#c084fc' }}>⬤ {dupInSheets.length} in sheet</span>}
                      </span>
                    </div>
                    <div className={styles.exportBtns}>
                      <button className={styles.exportBtn} onClick={exportSearchCSV}><DownloadIcon /> CSV</button>
                      <button className={styles.exportBtn} onClick={exportSearchJSON}><DownloadIcon /> JSON</button>
                    </div>
                  </div>
                  <div className={styles.videosGrid}>
                    {results.map(v => {
                      const chLink = `https://www.youtube.com/channel/${v.channelId}`;
                      const isInLocal = localChannelLinks.has(chLink);
                      const isInSheets = !isInLocal && sheetsChannelLinks.has(chLink);
                      const isNew = !isInLocal && !isInSheets;
                      return (
                        <a key={v.videoId} href={v.url} target="_blank" rel="noopener noreferrer"
                          className={styles.videoCard}
                          style={{
                            outline: isInLocal ? '1.5px solid rgba(251,146,60,0.5)' : isInSheets ? '1.5px solid rgba(192,132,252,0.5)' : undefined,
                            opacity: (isInLocal || isInSheets) ? 0.75 : 1,
                          }}
                        >
                          <div className={styles.thumbnailWrap}><img src={v.thumbnail} alt={v.title} /><span className={styles.durationBadge}>{v.duration}</span></div>
                          <div className={styles.videoInfo}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '2px' }}>
                              {isInLocal && (
                                <span style={{ fontSize: '10px', padding: '1px 7px', borderRadius: '10px', background: 'rgba(251,146,60,0.15)', color: '#fb923c', border: '1px solid rgba(251,146,60,0.3)', whiteSpace: 'nowrap', flexShrink: 0 }}>💾 In Local</span>
                              )}
                              {isInSheets && (
                                <span style={{ fontSize: '10px', padding: '1px 7px', borderRadius: '10px', background: 'rgba(192,132,252,0.15)', color: '#c084fc', border: '1px solid rgba(192,132,252,0.3)', whiteSpace: 'nowrap', flexShrink: 0 }}>📊 In Sheet</span>
                              )}
                              {isNew && (
                                <span style={{ fontSize: '10px', padding: '1px 7px', borderRadius: '10px', background: 'rgba(74,222,128,0.12)', color: '#4ade80', border: '1px solid rgba(74,222,128,0.3)', whiteSpace: 'nowrap', flexShrink: 0 }}>✦ New</span>
                              )}
                            </div>
                            <div className={styles.videoTitle}>{v.title}</div>
                            <div className={styles.channelName}>{v.channel}</div>
                            <div className={styles.videoMeta}>
                              <span className={styles.metaItem}><EyeIcon /> {v.viewsFormatted}</span>
                              <span className={styles.metaItem}><ThumbsUpIcon /> {v.likesFormatted}</span>
                              <span className={styles.metaItem}><CommentIcon /> {v.commentsFormatted}</span>
                            </div>
                            <div className={styles.publishDate}>Published {formatDate(v.publishedAt)}</div>
                          </div>
                        </a>
                      );
                    })}
                  </div>
                </>
              );
            })()}
            {searched && !loading && !error && results.length === 0 && (
              <div className={styles.emptyState}><div className={styles.emptyIcon}><VideoOffIcon /></div><h3>No new videos found</h3><p>All matching videos may already be saved.</p></div>
            )}
            {!searched && (
              <div className={styles.emptyState}><div className={styles.emptyIcon}><SearchIcon /></div><h3>Ready to search</h3><p>Enter a keyword and API keys. Previously saved videos are auto-excluded.</p></div>
            )}
          </>
        )}

        {/* ===== BULK SEARCH TAB ===== */}
        {activeTab === 'bulk' && (
          <>
            <div className={styles.searchPanel}>
              <div className={styles.panelTitle}><BoltIcon /> Bulk Keywords</div>
              <p className={styles.bulkHint}>Enter one keyword per line. Each keyword will be searched and results auto-saved.</p>
              <textarea
                className={styles.bulkKeywordsInput}
                placeholder={`how to make money online\nyoutube automation\npassive income ideas\naffiliate marketing tutorial`}
                value={bulkKeywords}
                onChange={e => setBulkKeywords(e.target.value)}
                disabled={bulkRunning}
              />

              <div className={styles.panelTitle}><FilterIcon /> Bulk Filters</div>
              <div className={styles.filtersGrid}>
                <div className={styles.filterGroup}><label>Results per Keyword</label><input type="number" min={1} value={bulkMaxResults} onChange={e => setBulkMaxResults(Math.max(1, parseInt(e.target.value) || 1))} disabled={bulkRunning} /></div>
                <div className={styles.filterGroup}>
                  <label>Search Rounds</label>
                  <input type="number" min={1} max={20} value={bulkRepeat} onChange={e => setBulkRepeat(Math.min(20, Math.max(1, parseInt(e.target.value) || 1)))} disabled={bulkRunning} />
                </div>
                <div className={styles.filterGroup}><label>Region</label><select value={bulkRegion} onChange={e => setBulkRegion(e.target.value)} disabled={bulkRunning}>{REGIONS.map(r => <option key={r.code} value={r.code}>{r.label}</option>)}</select></div>
                <div className={styles.filterGroup}><label>Sort By</label><select value={bulkOrder} onChange={e => setBulkOrder(e.target.value)} disabled={bulkRunning}>{SORT_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}</select></div>
                <div className={styles.filterGroup}><label>Time Frame</label><select value={bulkTimeFrame} onChange={e => setBulkTimeFrame(e.target.value)} disabled={bulkRunning}>{TIME_FRAMES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}</select></div>
                <div className={styles.filterGroup}><label>Duration</label><select value={bulkDuration} onChange={e => setBulkDuration(e.target.value)} disabled={bulkRunning}>{DURATIONS.map(d => <option key={d.value} value={d.value}>{d.label}</option>)}</select></div>
              </div>

              {/* Channel Country Filter */}
              <div className={styles.countryFilterSection}>
                <div className={styles.panelTitle}>🌍 Channel Country Filter</div>
                <div className={styles.countryFilterRow}>
                  <div className={styles.filterGroup}>
                    <label>Filter Mode</label>
                    <select value={bulkChannelFilterMode} onChange={e => setBulkChannelFilterMode(e.target.value as 'off' | 'include' | 'exclude')} disabled={bulkRunning}>
                      <option value="off">Off</option>
                      <option value="include">Include Only</option>
                      <option value="exclude">Exclude</option>
                    </select>
                  </div>
                  {bulkChannelFilterMode !== 'off' && (
                    <div className={styles.countryInput}>
                      <label className={styles.countryLabel}>
                        {bulkChannelFilterMode === 'include' ? 'Only show channels from:' : 'Hide channels from:'}
                      </label>
                      <input
                        type="text"
                        className={styles.keywordInput}
                        placeholder="US, GB, IN, BD (comma-separated country codes)"
                        value={bulkChannelCountryFilter}
                        onChange={e => setBulkChannelCountryFilter(e.target.value)}
                        disabled={bulkRunning}
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* Bulk Channel Stats Filter */}
              <div className={styles.countryFilterSection}>
                <div className={styles.panelTitle}>📊 Channel Stats Filter</div>
                <div className={styles.filtersGrid}>
                  <div className={styles.filterGroup}>
                    <label>Min Subscribers</label>
                    <input type="number" min={0} placeholder="e.g. 1000" value={bulkMinSubs} onChange={e => setBulkMinSubs(e.target.value === '' ? '' : Math.max(0, parseInt(e.target.value)))} disabled={bulkRunning} />
                  </div>
                  <div className={styles.filterGroup}>
                    <label>Max Subscribers</label>
                    <input type="number" min={0} placeholder="e.g. 100000" value={bulkMaxSubs} onChange={e => setBulkMaxSubs(e.target.value === '' ? '' : Math.max(0, parseInt(e.target.value)))} disabled={bulkRunning} />
                  </div>
                  <div className={styles.filterGroup}>
                    <label>Last Upload Within (Days)</label>
                    <input type="number" min={0} placeholder="e.g. 30" value={bulkLastUploadDays} onChange={e => setBulkLastUploadDays(e.target.value === '' ? '' : Math.max(0, parseInt(e.target.value)))} disabled={bulkRunning} />
                  </div>
                </div>
              </div>

              <div className={styles.apiKeysSection}>
                <div className={styles.panelTitle}><KeyIcon /> API Keys</div>
                <div className={styles.apiKeysHeader}>
                  <div className={styles.apiKeysLabelGroup}>
                    <span className={styles.apiKeysLabel}>One key per line</span>
                    <button className={styles.visibilityBtn} onClick={() => setShowBulkApiKeys(!showBulkApiKeys)} title={showBulkApiKeys ? "Hide keys" : "Show keys"} disabled={bulkRunning}>
                      {showBulkApiKeys ? <EyeOffIcon /> : <EyeIcon />} {showBulkApiKeys ? "Hide" : "Show"}
                    </button>
                  </div>
                  <span className={styles.keyCount}>{bulkKeyCount} key{bulkKeyCount !== 1 ? 's' : ''}</span>
                </div>
                <textarea className={`${styles.apiKeysInput} ${!showBulkApiKeys ? styles.apiKeysInputHidden : ''}`} placeholder="AIzaSyXXXXXXXXXXXXXXXXXXXXXXXXXXXXX" value={bulkApiKeys} onChange={e => setBulkApiKeys(e.target.value)} disabled={bulkRunning} spellCheck={false} />
              </div>

              {savedEntries.length > 0 && <div className={styles.dedupNotice}>🛡️ <strong>{savedEntries.length}</strong> saved video{savedEntries.length !== 1 ? 's' : ''} will be excluded from all searches</div>}

              <div className={styles.searchActions}>
                {!bulkRunning ? (
                  <button className={styles.bulkStartBtn} onClick={startBulkSearch}>
                    <BoltIcon /> Start Bulk Search
                  </button>
                ) : (
                  <button className={styles.bulkStopBtn} onClick={stopBulkSearch}>
                    <StopIcon /> Stop Bulk Search
                  </button>
                )}
              </div>
            </div>

            {/* Bulk Progress */}
            {(bulkRunning || bulkLog.length > 0) && (
              <div className={styles.bulkProgressPanel}>
                {bulkRunning && (
                  <div className={styles.progressSection}>
                    <div className={styles.progressHeader}>
                      <div className={styles.progressInfo}>
                        <span className={styles.progressKeyword}>🔍 &quot;{bulkProgress.keyword}&quot;</span>
                        <span className={styles.progressMeta}>Round {bulkProgress.round}/{bulkProgress.totalRounds} • Step {bulkProgress.current}/{bulkProgress.total}</span>
                      </div>
                      <span className={styles.progressPercent}>{Math.round((bulkProgress.current / Math.max(bulkProgress.total, 1)) * 100)}%</span>
                    </div>
                    <div className={styles.progressBar}>
                      <div className={styles.progressFill} style={{ width: `${(bulkProgress.current / Math.max(bulkProgress.total, 1)) * 100}%` }} />
                    </div>
                    <div className={styles.progressStats}>
                      <span>Total saved: <strong>{bulkProgress.totalSaved}</strong></span>
                    </div>
                  </div>
                )}
                <div className={styles.bulkLogBox}>
                  {bulkLog.map((line, i) => (
                    <div key={i} className={styles.logLine}>{line}</div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}

        {/* ===== SAVED RESULTS TAB ===== */}
        {activeTab === 'saved' && (
          <>
            <div className={styles.savedHeader}>
              <div className={styles.savedHeaderLeft}>
                <h2 className={styles.savedTitle}><ListIcon /> Saved Results <span className={styles.savedCount}>{savedEntries.length}</span></h2>
                {savedKeywords.length > 0 && (
                  <div className={styles.savedKeywordsWrap}>
                    <div className={styles.chipActions}>
                      <button className={styles.chipActionBtn} onClick={selectAllKeywords}>Select All</button>
                      <button className={styles.chipActionBtn} onClick={deselectAllKeywords}>Clear</button>
                    </div>
                    <div className={styles.savedKeywords}>
                      {savedKeywords.map(kw => (
                        <span key={kw} className={`${styles.keywordChip} ${selectedKeywords.has(kw) ? styles.keywordChipActive : ''}`} onClick={() => toggleKeyword(kw)}>
                          {selectedKeywords.has(kw) && <span className={styles.chipCheck}>✓</span>}
                          {kw} <span className={styles.chipCount}>{savedEntries.filter(e => e.keyword === kw).length}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
              <div className={styles.savedActions}>
                <input type="text" className={styles.savedCountryFilter} placeholder="Country code (e.g. US)" value={savedCountryFilter} onChange={e => setSavedCountryFilter(e.target.value)} maxLength={2} />
                <input type="number" min={0} className={styles.savedCountryFilter} placeholder="Min Subs" value={savedMinSubs} onChange={e => setSavedMinSubs(e.target.value === '' ? '' : parseInt(e.target.value))} />
                <input type="number" min={0} className={styles.savedCountryFilter} placeholder="Max Subs" value={savedMaxSubs} onChange={e => setSavedMaxSubs(e.target.value === '' ? '' : parseInt(e.target.value))} />
                <input type="number" min={0} className={styles.savedCountryFilter} style={{ width: '150px' }} placeholder="Last Upload (Days)" value={savedLastUploadDays} onChange={e => setSavedLastUploadDays(e.target.value === '' ? '' : parseInt(e.target.value))} />
                <input type="text" className={styles.savedSearch} placeholder="Search channel or keyword..." value={savedSearchText} onChange={e => setSavedSearchText(e.target.value)} />
                {filteredSaved.length > 0 && (
                  <button className={styles.downloadBtn} onClick={exportSavedCSV}>
                    <DownloadIcon /> Export CSV {selectedKeywords.size > 0 && `(${filteredSaved.length})`}
                  </button>
                )}
                {selectedKeywords.size > 0 && (
                  <button className={styles.deleteBtn} onClick={clearSelectedKeywords}>
                    <TrashIcon /> Delete Selected ({selectedKeywords.size})
                  </button>
                )}
                {savedEntries.length > 0 && (
                  <button className={styles.deleteBtn} onClick={clearAllSaved}><TrashIcon /> Clear All</button>
                )}
              </div>
            </div>
            {filteredSaved.length > 0 ? (
              <div className={styles.savedTable}>
                <div className={styles.tableHead}>
                  <div>Channel</div><div>Country</div><div>Subs</div><div>Last Upload</div><div>Video</div><div>Date</div><div>Keyword</div><div></div>
                </div>
                {filteredSaved.map(entry => (
                  <div key={entry.videoId} className={styles.tableRow}>
                    <div className={styles.tdChannel}><a href={entry.channelLink || '#'} target="_blank" rel="noopener noreferrer">{entry.channelName}</a></div>
                    <div className={styles.tdCountry}>{entry.channelCountry || <span style={{ opacity: 0.3 }}>-</span>}</div>
                    <div className={styles.tdCountry}>{entry.channelSubscribers ? formatNumber(entry.channelSubscribers) : <span style={{ opacity: 0.3 }}>-</span>}</div>
                    <div className={styles.tdCountry}>{entry.channelLastUploadDate ? formatDate(entry.channelLastUploadDate) : <span style={{ opacity: 0.3 }}>-</span>}</div>
                    <div className={styles.tdVideo}><a href={entry.videoLink} target="_blank" rel="noopener noreferrer" title={entry.videoTitle}>{entry.videoTitle.length > 50 ? entry.videoTitle.slice(0, 50) + '...' : entry.videoTitle}</a></div>
                    <div className={styles.tdDate}>{formatDate(entry.uploadDate)}</div>
                    <div className={styles.tdKeyword}>{entry.keyword}</div>
                    <div className={styles.tdAction}><button className={styles.rowDeleteBtn} onClick={() => deleteSavedEntry(entry.videoId)}><TrashIcon /></button></div>
                  </div>
                ))}
              </div>
            ) : (
              <div className={styles.emptyState}><div className={styles.emptyIcon}><SaveIcon /></div><h3>{savedEntries.length === 0 ? 'No saved results yet' : 'No results match filter'}</h3><p>{savedEntries.length === 0 ? 'Use Search or Bulk Search to find and save videos.' : 'Try a different filter.'}</p></div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
