import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { track } from '../../analytics/track';

const API_BASE_URL = (import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '');

// Cover image through our own server (server/routes/videoThumbRoutes.js): the
// visitor's browser never contacts YouTube before a video is played (KVKK)
export const youtubeThumbnail = (id, size = 'hqdefault') => `${API_BASE_URL}/yt-thumb/${id}/${size}`;

// Only for search engines' structured data (no request from the browser)
export const youtubeThumbnailPublic = (id, size = 'hqdefault') => `https://i.ytimg.com/vi/${id}/${size}.jpg`;

/*
  Lightweight YouTube player: only a cover image (from our own server) is
  loaded with the page; the real player (youtube-nocookie.com) is created when
  the visitor clicks. Nothing reaches Google until a video is played.
  With autoPlay the player starts at once (only after a visitor's click).
*/
export default function YouTubeEmbed({ id, title, className = '', autoPlay = false }) {
  const { t } = useTranslation();
  // autoPlay: the visitor already chose this video (e.g. from a playlist)
  const [playing, setPlaying] = useState(autoPlay);

  if (!id) {
    return null;
  }

  function play() {
    setPlaying(true);
    track('video_play', { video_id: id, video_title: title || id });
  }

  return (
    <div className={`youtubeEmbed ${className}`}>
      {playing ? (
        <iframe
          src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&modestbranding=1`}
          title={title || 'YouTube'}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
        />
      ) : (
        <button type="button" onClick={play} aria-label={`${t('videos.play')}: ${title || ''}`}>
          <img src={youtubeThumbnail(id)} alt={title || ''} loading="lazy" decoding="async" />
          <span className="youtubeEmbedPlay" aria-hidden="true">
            <svg viewBox="0 0 68 48"><path d="M66.5 7.7a8.6 8.6 0 0 0-6-6C55.2.3 34 .3 34 .3s-21.2 0-26.5 1.4a8.6 8.6 0 0 0-6 6C.1 13 .1 24 .1 24s0 11 1.4 16.3a8.6 8.6 0 0 0 6 6C12.8 47.7 34 47.7 34 47.7s21.2 0 26.5-1.4a8.6 8.6 0 0 0 6-6C67.9 35 67.9 24 67.9 24s0-11-1.4-16.3Z" fill="currentColor"/><path d="m27 34 18-10-18-10z" fill="#fff"/></svg>
          </span>
        </button>
      )}
    </div>
  );
}
