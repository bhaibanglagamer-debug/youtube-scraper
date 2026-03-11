'use client';

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search, Copy, Check, Youtube, Zap, AlertTriangle,
  Tag, TrendingUp, Bookmark, ChevronRight, Hash
} from 'lucide-react';

interface ResultData {
  title: string;
  channelName: string;
  description: string;
  category: string;
  videoTags: string[];
  searchKeywords: string[];
  channelKeywords: string[];
}

interface Section {
  id: string;
  label: string;
  sublabel: string;
  icon: React.ReactNode;
  keywords: string[];
  accent: string;        // CSS color
  accentBg: string;      // translucent bg
  accentBorder: string;  // translucent border
}

/* ─────────────────────────────────────────────────────── */
/* KEYWORD PILL                                            */
/* ─────────────────────────────────────────────────────── */
function Pill({
  text,
  uid,
  copiedKey,
  onCopy,
}: {
  text: string;
  uid: string;
  copiedKey: string | null;
  onCopy: (text: string, uid: string) => void;
}) {
  const copied = copiedKey === uid;
  return (
    <motion.button
      layout
      initial={{ opacity: 0, scale: 0.88 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ type: 'spring', stiffness: 400, damping: 28 }}
      onClick={() => onCopy(text, uid)}
      className={`kw-pill ${copied ? 'copied-pill' : ''}`}
    >
      <span>{text}</span>
      {copied
        ? <Check style={{ width: 11, height: 11, flexShrink: 0 }} />
        : <Copy style={{ width: 11, height: 11, flexShrink: 0, opacity: 0.45 }} />
      }
    </motion.button>
  );
}

/* ─────────────────────────────────────────────────────── */
/* KEYWORD SECTION CARD                                    */
/* ─────────────────────────────────────────────────────── */
function SectionCard({
  section,
  copiedKey,
  copiedSection,
  onCopyPill,
  onCopySection,
}: {
  section: Section;
  copiedKey: string | null;
  copiedSection: string | null;
  onCopyPill: (text: string, uid: string) => void;
  onCopySection: (kws: string[], id: string) => void;
}) {
  const cs = copiedSection === section.id;
  return (
    <motion.div
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 280, damping: 26 }}
      style={{
        background: `linear-gradient(135deg, ${section.accentBg} 0%, rgba(255,255,255,0.025) 100%)`,
        border: `1px solid ${section.accentBorder}`,
        borderRadius: 20,
        overflow: 'hidden',
      }}
    >
      {/* Section header */}
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '18px 22px 16px',
        borderBottom: '1px solid rgba(255,255,255,0.06)',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div
            className="section-badge"
            style={{ background: section.accentBg, border: `1px solid ${section.accentBorder}` }}
          >
            {React.cloneElement(section.icon as React.ReactElement<{ style?: React.CSSProperties }>, {
              style: { width: 16, height: 16, color: section.accent }
            })}
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: '0.9rem', fontWeight: 700, color: '#e2e8f0' }}>
                {section.label}
              </span>
              <span className="count-chip">{section.keywords.length}</span>
            </div>
            <p style={{ fontSize: '0.72rem', color: 'var(--muted)', marginTop: 2 }}>
              {section.sublabel}
            </p>
          </div>
        </div>

        <button
          onClick={() => onCopySection(section.keywords, section.id)}
          className={`btn-ghost ${cs ? 'copied' : ''}`}
        >
          {cs ? <Check style={{ width: 12, height: 12 }} /> : <Copy style={{ width: 12, height: 12 }} />}
          {cs ? 'Copied!' : 'Copy all'}
        </button>
      </div>

      {/* Pills */}
      <div style={{ padding: '16px 22px 20px', display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        {section.keywords.map((kw, i) => (
          <Pill
            key={`${section.id}-${i}`}
            text={kw}
            uid={`${section.id}-${i}`}
            copiedKey={copiedKey}
            onCopy={onCopyPill}
          />
        ))}
      </div>
    </motion.div>
  );
}

/* ─────────────────────────────────────────────────────── */
/* MAIN PAGE                                               */
/* ─────────────────────────────────────────────────────── */
export default function KeywordGenerator() {
  const [url, setUrl] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [data, setData] = useState<ResultData | null>(null);
  const [error, setError] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [copiedSection, setCopiedSection] = useState<string | null>(null);
  const [copiedAll, setCopiedAll] = useState(false);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!url.trim()) return;
    setIsLoading(true);
    setError('');
    setData(null);
    try {
      const res = await fetch('/api/generate-keywords', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to fetch keywords');
      setData({
        title: json.title || '',
        channelName: json.channelName || '',
        description: json.description || '',
        category: json.category || '',
        videoTags: json.videoTags || [],
        searchKeywords: json.searchKeywords || [],
        channelKeywords: json.channelKeywords || [],
      });
    } catch (err: any) {
      setError(err.message || 'Unexpected error');
    } finally {
      setIsLoading(false);
    }
  };

  const copyPill = (text: string, uid: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(uid);
    setTimeout(() => setCopiedKey(null), 1800);
  };

  const copySection = (keywords: string[], id: string) => {
    navigator.clipboard.writeText(keywords.join(', '));
    setCopiedSection(id);
    setTimeout(() => setCopiedSection(null), 1800);
  };

  const copyAll = () => {
    if (!data) return;
    const all = [...new Set([...data.videoTags, ...data.searchKeywords, ...data.channelKeywords])];
    navigator.clipboard.writeText(all.join(', '));
    setCopiedAll(true);
    setTimeout(() => setCopiedAll(false), 1800);
  };

  const getSections = (d: ResultData): Section[] => {
    const s: Section[] = [];
    if (d.videoTags.length)
      s.push({
        id: 'tags',
        label: 'Video Tags',
        sublabel: 'Actual tags the creator set on their videos',
        icon: <Tag />,
        keywords: d.videoTags,
        accent: '#a78bfa',
        accentBg: 'rgba(139,92,246,0.08)',
        accentBorder: 'rgba(139,92,246,0.2)',
      });
    if (d.searchKeywords.length)
      s.push({
        id: 'search',
        label: 'Search Keywords',
        sublabel: 'Terms to search on YouTube to discover similar channels',
        icon: <TrendingUp />,
        keywords: d.searchKeywords,
        accent: '#f472b6',
        accentBg: 'rgba(236,72,153,0.08)',
        accentBorder: 'rgba(236,72,153,0.2)',
      });
    if (d.channelKeywords.length)
      s.push({
        id: 'channel',
        label: 'Channel Keywords',
        sublabel: "Keywords from the channel's own branding settings",
        icon: <Bookmark />,
        keywords: d.channelKeywords,
        accent: '#60a5fa',
        accentBg: 'rgba(59,130,246,0.08)',
        accentBorder: 'rgba(59,130,246,0.2)',
      });
    return s;
  };

  const total = data
    ? data.videoTags.length + data.searchKeywords.length + data.channelKeywords.length
    : 0;

  return (
    <>
      {/* Background */}
      <div className="bg-scene" />

      <div style={{ position: 'relative', zIndex: 1, minHeight: '100vh', padding: '0 0 80px' }}>

        {/* ── Hero ── */}
        <div style={{ textAlign: 'center', padding: '72px 24px 0' }}>
          <motion.div
            initial={{ opacity: 0, y: -16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
          >
            {/* Logo badge */}
            <div style={{
              display: 'inline-flex', alignItems: 'center', gap: 8,
              padding: '8px 16px',
              borderRadius: 100,
              background: 'rgba(255,255,255,0.05)',
              border: '1px solid rgba(255,255,255,0.1)',
              marginBottom: 28,
            }}>
              <Youtube style={{ width: 16, height: 16, color: '#ff3b57' }} />
              <span style={{ fontSize: '0.78rem', fontWeight: 600, color: '#94a3b8', letterSpacing: '0.06em' }}>
                YOUTUBE KEYWORD EXTRACTOR
              </span>
              <Zap style={{ width: 14, height: 14, color: '#a78bfa' }} />
            </div>

            <h1 style={{
              fontSize: 'clamp(2.6rem, 7vw, 5rem)',
              fontWeight: 900,
              lineHeight: 1.08,
              letterSpacing: '-0.03em',
              marginBottom: 18,
            }}>
              Find keywords that<br />
              <span className="gradient-text">actually work</span>
            </h1>

            <p style={{
              fontSize: 'clamp(0.95rem, 2vw, 1.1rem)',
              color: '#64748b',
              maxWidth: 480,
              margin: '0 auto 48px',
              lineHeight: 1.7,
            }}>
              Paste any YouTube video or channel link. Get real tags, search terms,
              and channel keywords — powered by the YouTube API.
            </p>
          </motion.div>

          {/* ── Search bar ── */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15, duration: 0.55 }}
            style={{ maxWidth: 660, margin: '0 auto 72px' }}
          >
            <div className="card-bright" style={{ padding: '6px 6px 6px 20px', display: 'flex', alignItems: 'center', gap: 10 }}>
              <Search style={{ width: 18, height: 18, color: '#475569', flexShrink: 0 }} />
              <form
                onSubmit={handleGenerate}
                style={{ display: 'flex', flex: 1, gap: 10, alignItems: 'center' }}
              >
                <input
                  type="url"
                  value={url}
                  onChange={e => setUrl(e.target.value)}
                  placeholder="youtube.com/watch?v=... or youtube.com/@channel"
                  style={{
                    flex: 1,
                    background: 'transparent',
                    border: 'none',
                    outline: 'none',
                    color: '#e2e8f0',
                    fontSize: '0.92rem',
                    fontWeight: 500,
                    padding: '8px 0',
                    minWidth: 0,
                  }}
                  required
                />
                <button
                  type="submit"
                  disabled={isLoading || !url.trim()}
                  className="btn-primary"
                  style={{ borderRadius: 12, padding: '12px 22px', fontSize: '0.875rem' }}
                >
                  {isLoading ? (
                    <>
                      <div
                        style={{
                          width: 14, height: 14, borderRadius: '50%',
                          border: '2px solid rgba(255,255,255,0.3)',
                          borderTopColor: '#fff',
                          animation: 'spin 0.7s linear infinite',
                        }}
                      />
                      Analyzing
                    </>
                  ) : (
                    <>Extract Keywords <ChevronRight style={{ width: 15, height: 15 }} /></>
                  )}
                </button>
              </form>
            </div>
            <p style={{ fontSize: '0.73rem', color: '#334155', marginTop: 12 }}>
              Supports video links, channel handles, and channel URLs
            </p>
          </motion.div>
        </div>

        {/* ── Content area ── */}
        <div style={{ maxWidth: 900, margin: '0 auto', padding: '0 20px' }}>
          <AnimatePresence mode="wait">

            {/* Loading */}
            {isLoading && (
              <motion.div
                key="loader"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                style={{ textAlign: 'center', padding: '48px 0' }}
              >
                <div className="spinner" style={{ margin: '0 auto 20px' }} />
                <p style={{ color: '#64748b', fontSize: '0.9rem' }}>
                  Fetching data from YouTube API...
                </p>
                <p style={{ color: '#334155', fontSize: '0.78rem', marginTop: 6 }}>
                  May take a few seconds while we rotate through API keys
                </p>
              </motion.div>
            )}

            {/* Error */}
            {error && !isLoading && (
              <motion.div
                key="error"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                style={{
                  display: 'flex', alignItems: 'flex-start', gap: 14,
                  padding: '18px 20px',
                  background: 'rgba(239,68,68,0.07)',
                  border: '1px solid rgba(239,68,68,0.2)',
                  borderRadius: 16,
                  maxWidth: 600, margin: '0 auto',
                }}
              >
                <AlertTriangle style={{ width: 20, height: 20, color: '#f87171', flexShrink: 0, marginTop: 2 }} />
                <div>
                  <p style={{ fontWeight: 600, color: '#fca5a5', fontSize: '0.9rem', marginBottom: 4 }}>Error</p>
                  <p style={{ color: '#fca5a5', fontSize: '0.83rem', opacity: 0.8 }}>{error}</p>
                </div>
              </motion.div>
            )}

            {/* Results */}
            {data && !isLoading && (
              <motion.div
                key="results"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
              >
                {/* Results header card */}
                <div className="card-bright" style={{ padding: '24px 28px', marginBottom: 20 }}>
                  <div style={{
                    display: 'flex', flexWrap: 'wrap',
                    justifyContent: 'space-between', alignItems: 'flex-start', gap: 16
                  }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <p style={{ fontSize: '0.72rem', fontWeight: 600, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 8 }}>
                        Result
                      </p>
                      <h2 style={{
                        fontSize: 'clamp(1.05rem, 3vw, 1.35rem)',
                        fontWeight: 800,
                        color: '#f1f5f9',
                        lineHeight: 1.3,
                        marginBottom: 8,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        display: '-webkit-box',
                        WebkitLineClamp: 2,
                        WebkitBoxOrient: 'vertical',
                      } as React.CSSProperties}>
                        {data.title}
                      </h2>
                      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
                        <span style={{ fontSize: '0.82rem', color: '#64748b', fontWeight: 500 }}>
                          {data.channelName}
                        </span>
                        {data.category && (
                          <span style={{
                            display: 'inline-flex', alignItems: 'center', gap: 4,
                            fontSize: '0.71rem', fontWeight: 600,
                            padding: '3px 9px', borderRadius: 100,
                            background: 'rgba(139,92,246,0.1)',
                            border: '1px solid rgba(139,92,246,0.2)',
                            color: '#c4b5fd',
                          }}>
                            <Hash style={{ width: 10, height: 10 }} />
                            {data.category.split(',')[0].trim()}
                          </span>
                        )}
                        <span style={{
                          fontSize: '0.71rem', fontWeight: 700,
                          padding: '3px 9px', borderRadius: 100,
                          background: 'rgba(255,255,255,0.06)',
                          border: '1px solid rgba(255,255,255,0.1)',
                          color: '#94a3b8',
                        }}>
                          {total} keywords
                        </span>
                      </div>
                    </div>

                    <button
                      onClick={copyAll}
                      className={`btn-copy-all ${copiedAll ? 'copied' : ''}`}
                      style={{ flexShrink: 0 }}
                    >
                      {copiedAll
                        ? <><Check style={{ width: 14, height: 14 }} /> Copied!</>
                        : <><Copy style={{ width: 14, height: 14 }} /> Copy All Keywords</>
                      }
                    </button>
                  </div>
                </div>

                {/* Keyword sections */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  {getSections(data).map(section => (
                    <SectionCard
                      key={section.id}
                      section={section}
                      copiedKey={copiedKey}
                      copiedSection={copiedSection}
                      onCopyPill={copyPill}
                      onCopySection={copySection}
                    />
                  ))}
                </div>
              </motion.div>
            )}

            {/* Empty state */}
            {!data && !isLoading && !error && (
              <motion.div
                key="empty"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                style={{ textAlign: 'center', padding: '32px 0 0' }}
              >
                <div style={{
                  display: 'inline-grid',
                  gridTemplateColumns: '1fr 1fr 1fr',
                  gap: 16, maxWidth: 560, width: '100%',
                }}>
                  {[
                    { icon: <Tag style={{ width: 20, height: 20, color: '#a78bfa' }} />, label: 'Video Tags', desc: 'Real tags from the creator' },
                    { icon: <TrendingUp style={{ width: 20, height: 20, color: '#f472b6' }} />, label: 'Search Terms', desc: 'What people actually search' },
                    { icon: <Bookmark style={{ width: 20, height: 20, color: '#60a5fa' }} />, label: 'Channel Tags', desc: 'From branding settings' },
                  ].map(item => (
                    <div key={item.label} style={{
                      padding: '20px 16px',
                      background: 'rgba(255,255,255,0.03)',
                      border: '1px solid rgba(255,255,255,0.07)',
                      borderRadius: 16,
                      textAlign: 'center',
                    }}>
                      <div style={{ marginBottom: 10, display: 'flex', justifyContent: 'center' }}>
                        {item.icon}
                      </div>
                      <p style={{ fontSize: '0.82rem', fontWeight: 700, color: '#94a3b8', marginBottom: 4 }}>
                        {item.label}
                      </p>
                      <p style={{ fontSize: '0.73rem', color: '#334155' }}>{item.desc}</p>
                    </div>
                  ))}
                </div>
              </motion.div>
            )}

          </AnimatePresence>
        </div>
      </div>
    </>
  );
}
