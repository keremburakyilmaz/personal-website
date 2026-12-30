import { useEffect, useMemo, useState } from 'react';
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar, Cell } from 'recharts';
import './SpotifyBrain.css';
import '../../styles/route-system.css';
import dashboardData from '../../assets/dashboard_data.json';
import { buildPredictionView } from './spotifyPredictionView';
import { spotifyPlaylists } from './spotifyPlaylists';

const MOOD_PALETTE = [
  'var(--chart-1)',
  'var(--chart-2)',
  'var(--chart-3)',
  'var(--chart-4)',
  'var(--chart-5)',
  'var(--chart-6)'
];

const data = dashboardData;

export default function SpotifyBrain() {
  const [currentHour, setCurrentHour] = useState(new Date().getHours());

  // Update current hour periodically to keep the highlight accurate
  useEffect(() => {
    const updateHour = () => {
      setCurrentHour(new Date().getHours());
    };
    
    // Update immediately and then every minute
    updateHour();
    const interval = setInterval(updateHour, 60000);
    
    return () => clearInterval(interval);
  }, []);

  // Format timestamp for display
  const formatTimestamp = (timestamp) => {
    const date = new Date(timestamp);
    const now = new Date();
    const diffMs = now - date;
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins} minute${diffMins > 1 ? 's' : ''} ago`;
    if (diffHours < 24) return `${diffHours} hour${diffHours > 1 ? 's' : ''} ago`;
    if (diffDays < 7) return `${diffDays} day${diffDays > 1 ? 's' : ''} ago`;
    return date.toLocaleDateString();
  };

  // Format timestamp for recently played cards (e.g., "02:36 PM")
  const formatTimestampShort = (timestamp) => {
    const date = new Date(timestamp);
    return date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
  };

  // Helper function to safely handle NaN/null/undefined values
  const safeNumber = (value, defaultValue = 0) => {
    if (value === null || value === undefined) {
      return defaultValue;
    }
    // Handle string "NaN" or actual NaN
    if (value === "NaN" || (typeof value === 'number' && isNaN(value))) {
      return defaultValue;
    }
    // Convert string numbers to numbers
    if (typeof value === 'string' && value !== "NaN") {
      const parsed = parseFloat(value);
      if (!isNaN(parsed)) {
        return parsed;
      }
    }
    return value;
  };

  // Helper function to safely format numbers with fallback
  const safeToFixed = (value, decimals = 1, fallback = 'N/A') => {
    const num = safeNumber(value);
    if (num === 0 && value !== 0 && (value === null || value === undefined || isNaN(value))) {
      return fallback;
    }
    return num.toFixed(decimals);
  };

  // Prepare session probabilities data
  const sessionProbsData = useMemo(
    () => Object.entries(data.session_probs || {}).map(([hour, prob]) => ({
      hour: parseInt(hour, 10),
      hourLabel: `${parseInt(hour, 10) % 12 || 12}${parseInt(hour, 10) >= 12 ? 'PM' : 'AM'}`,
      probability: safeNumber(prob, 0),
      isCurrentHour: parseInt(hour, 10) === currentHour
    })),
    [currentHour]
  );

  // Prepare mood trajectory data
  const moodTrajectoryData = useMemo(
    () => data.mood_trajectory && Array.isArray(data.mood_trajectory)
      ? data.mood_trajectory
        .filter(item => item && item.time && !isNaN(item.valence) && !isNaN(item.energy))
        .map(item => ({
          time: new Date(item.time).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
          timestamp: new Date(item.time).getTime(),
          valence: safeNumber(item.valence),
          energy: safeNumber(item.energy)
        }))
      : [],
    []
  );

  // Prepare cluster radar data
  const getClusterRadarData = (cluster) => {
    const centroid = cluster.centroid || {};
    return [
      { feature: 'Valence', value: safeNumber(centroid.valence, 0) * 100 },
      { feature: 'Energy', value: safeNumber(centroid.energy, 0) * 100 },
      { feature: 'Dance', value: safeNumber(centroid.danceability, 0) * 100 },
      { feature: 'Acoustic', value: safeNumber(centroid.acousticness, 0) * 100 },
      { feature: 'Instrumental', value: safeNumber(centroid.instrumentalness, 0) * 100 },
      { feature: 'Tempo', value: safeNumber(centroid.tempo_norm, 0) * 100 }
    ];
  };

  // Get confidence color
  const getConfidenceColor = (confidence) => {
    const conf = safeNumber(confidence, 0);
    if (conf >= 0.8) return 'var(--good)';
    if (conf >= 0.5) return 'var(--warn)';
    return 'var(--bad)';
  };

  // Get mood color based on cluster - supports 3-15 clusters with muted colors
  const getMoodColor = (clusterId) => {
    const normalizedId = Number(clusterId);
    if (!Number.isFinite(normalizedId)) return MOOD_PALETTE[0];
    return MOOD_PALETTE[Math.abs(Math.trunc(normalizedId)) % MOOD_PALETTE.length];
  };

  const nextPrediction = data.next_prediction || {};
  const predictionView = buildPredictionView(nextPrediction);
  const confidencePercent = safeToFixed(predictionView.confidence * 100, 1, '0.0');
  const leadingDirection = predictionView.directions[0] || {
    clusterId: nextPrediction.mood_cluster_id,
    label: nextPrediction.mood_label || 'Awaiting enough listening context',
    probability: predictionView.confidence
  };
  const visibleRecentlyPlayed = useMemo(() => (data.recently_played || []).slice(0, 12), []);
  const visibleMoodClusters = useMemo(() => (data.mood_clusters || []).slice(0, 6), []);
  const moodClusterLabels = useMemo(
    () => new Map((data.mood_clusters || []).map((cluster) => [cluster.cluster_id, cluster.label])),
    []
  );
  const topHours = useMemo(() => (data.top_hours || []).slice(0, 3), []);

  return (
    <section className="spotify-brain-section">
      <div className="spotify-brain-header">
        <span className="page-header__label">Music Intelligence</span>
        <h1>My Spotify <span>Brain</span></h1>
        <p className="last-updated">
          Last updated: {new Date(data.generated_at).toLocaleString()}
        </p>
      </div>

      <div className="dashboard-layout">
        {/* 2xn Grid */}
        <div className="dashboard-grid">
          {/* Recently Played Stream - Horizontal Cards */}
          <div className="recently-played-stream-card">
            <div className="recently-played-stream-header">
              <h2>Recently Played</h2>
              <button className="refresh-button" aria-label="Refresh" type="button">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" />
                  <path d="M21 3v5h-5" />
                  <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" />
                  <path d="M3 21v-5h5" />
                </svg>
              </button>
            </div>
            <div className="recently-played-stream">
              {visibleRecentlyPlayed.map((track, index) => {
                const moodLabel = moodClusterLabels.get(track.mood_cluster_id) || `Cluster ${track.mood_cluster_id}`;
                
                return (
                  <div key={`${track.track_id}-${index}`} className="recently-played-card-item">
                    <div className="card-album-art">
                      <img
                        src={track.image_url}
                        alt={`${track.track_name} by ${track.artist_name}`}
                        loading="lazy"
                        decoding="async"
                        onError={(e) => {
                          e.target.src = 'https://via.placeholder.com/200?text=No+Image';
                        }}
                      />
                    </div>
                    <div className="card-info">
                      <div className="card-song-title">{track.track_name}</div>
                      <div className="card-artist">{track.artist_name}</div>
                      <div className="card-timestamp" title={formatTimestamp(track.played_at)}>
                        {formatTimestampShort(track.played_at)}
                      </div>
                      {track.mood_cluster_id !== undefined && (
                        <div className="card-mood-tag">Mood / {moodLabel}</div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="spotify-playlists-card">
            <div className="spotify-playlists-header">
              <div>
                <h2>Mood Playlists</h2>
                <p>Eight corners of my listening, collected by feeling.</p>
              </div>
              <span>{String(spotifyPlaylists.length).padStart(2, '0')} collections</span>
            </div>
            <ol className="spotify-playlists-grid" aria-label="My Spotify playlists">
              {spotifyPlaylists.map((playlist, index) => (
                <li key={playlist.url}>
                  <a
                    className="spotify-playlist-link"
                    href={playlist.url}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={`Open ${playlist.name} on Spotify`}
                  >
                    <span className="spotify-playlist-index">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <span className="spotify-playlist-name">{playlist.name}</span>
                    <span className="spotify-playlist-arrow" aria-hidden="true">&#8599;</span>
                  </a>
                </li>
              ))}
            </ol>
          </div>

          {/* Listening Direction Prediction Card */}
          <div className="mood-prediction-card" style={{ borderColor: getMoodColor(leadingDirection.clusterId) }}>
            <div className="prediction-card-header">
              <h2>Where My Listening Is Going</h2>
              <div className="prediction-badges">
                {predictionView.predictabilityLabel && (
                  <span className="predictability-badge" data-level={predictionView.predictability}>
                    {predictionView.predictabilityLabel}
                  </span>
                )}
                <span className="prediction-source" data-baseline={predictionView.isBaseline || undefined}>
                  {predictionView.sourceLabel}
                </span>
              </div>
            </div>
            <p className="prediction-intro">
              {predictionView.abstained
                ? 'No direction clears the reliability threshold. These are scenarios, not a committed prediction.'
                : 'Likely next directions from the current session, not an exact-song promise.'}
            </p>
            {predictionView.directions.length > 0 ? (
              <ol className="mood-direction-list" aria-label="Likely listening directions">
                {predictionView.directions.map((direction, index) => (
                  <li key={`${direction.clusterId}-${direction.label}-${index}`} className="mood-direction-item">
                    <span className="direction-rank">{String(index + 1).padStart(2, '0')}</span>
                    <div className="direction-content">
                      <div className="direction-copy">
                        <span className="direction-label">{direction.label}</span>
                        <span className="direction-probability">
                          {safeToFixed(direction.probability * 100, 1)}%
                        </span>
                      </div>
                      <div className="direction-track" aria-hidden="true">
                        <span
                          style={{
                            width: `${direction.probability * 100}%`,
                            backgroundColor: getMoodColor(direction.clusterId)
                          }}
                        />
                      </div>
                    </div>
                  </li>
                ))}
              </ol>
            ) : (
              <div className="mood-label">{leadingDirection.label}</div>
            )}
            <div className="confidence-section">
              <div className="confidence-label">{predictionView.confidenceLabel}</div>
              <div className="confidence-bar-container">
                <div 
                  className="confidence-bar" 
                  style={{ 
                    width: `${confidencePercent}%`,
                    backgroundColor: getConfidenceColor(predictionView.confidence)
                  }}
                />
              </div>
              <div className="confidence-value" style={{ color: getConfidenceColor(predictionView.confidence) }}>
                {confidencePercent}%
              </div>
            </div>
            <p className="prediction-method-note">
              {predictionView.sourceDetail}
              {predictionView.modelVersion && (
                <span className="prediction-version"> Model {predictionView.modelVersion}.</span>
              )}
            </p>
            {(predictionView.validationReliability !== null
              || predictionView.switchProbability !== null
              || predictionView.normalizedEntropy !== null) && (
              <dl className="prediction-evidence-grid">
                {predictionView.validationReliability !== null && (
                  <div>
                    <dt>Holdout reliability</dt>
                    <dd>{safeToFixed(predictionView.validationReliability * 100, 1)}%</dd>
                  </div>
                )}
                {predictionView.switchProbability !== null && (
                  <div>
                    <dt>Direction-switch likelihood</dt>
                    <dd>{safeToFixed(predictionView.switchProbability * 100, 1)}%</dd>
                  </div>
                )}
                {predictionView.normalizedEntropy !== null && (
                  <div>
                    <dt>Uncertainty</dt>
                    <dd>{safeToFixed(predictionView.normalizedEntropy * 100, 1)}%</dd>
                  </div>
                )}
              </dl>
            )}
            {(predictionView.contextDescription || predictionView.recentWindowSize) && (
              <p className="prediction-context-note">
                Based on {predictionView.recentWindowSize || 'recent'} tracks
                {predictionView.contextDescription && ` · ${predictionView.contextDescription}`}.
              </p>
            )}
            {nextPrediction.genre_family && (
              <div className="genre-family">
                <span className="genre-label">Genre:</span> {nextPrediction.genre_family}
              </div>
            )}
            {nextPrediction.recommended_tracks && nextPrediction.recommended_tracks.length > 0 && (
              <div className="recommended-tracks-section">
                <h3 className="recommended-tracks-title">Tracks Near the Leading Direction</h3>
                <div className="recommended-tracks-grid">
                  {nextPrediction.recommended_tracks.slice(0, 3).map((track, index) => (
                    <div key={track.track_id || index} className="recommended-track-card">
                      <img 
                        src={track.image_url} 
                        alt={`${track.track_name} by ${track.artist_name}`}
                        className="recommended-track-image"
                        onError={(e) => {
                          e.target.src = 'https://via.placeholder.com/150?text=No+Image';
                        }}
                      />
                      <div className="recommended-track-info">
                        <div className="recommended-track-name">{track.track_name}</div>
                        <div className="recommended-track-artist">{track.artist_name}</div>
                        {track.confidence_score !== undefined && (
                          <div className="recommended-track-confidence">
                            {safeToFixed(track.confidence_score * 100, 0)}% match
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Hourly Session Start Probability Chart */}
          <div className="session-prob-card">
            <h2>Hourly Session Start Probability</h2>
            {topHours.length > 0 && (
              <div className="top-hours-info">
                <p className="top-hours-label">Top Hours:</p>
                <div className="top-hours-list">
                  {topHours.map((item, idx) => (
                    <span key={idx} className="top-hour-badge">
                      {item.hour % 12 || 12}{item.hour >= 12 ? 'PM' : 'AM'} ({safeToFixed(item.probability * 100, 1)}%)
                    </span>
                  ))}
                </div>
              </div>
            )}
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={sessionProbsData}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
                <XAxis
                  dataKey="hourLabel"
                  stroke="var(--line-strong)"
                  tick={{ fill: 'var(--ink-faint)', fontSize: 11 }}
                />
                <YAxis
                  stroke="var(--line-strong)"
                  tick={{ fill: 'var(--ink-faint)', fontSize: 11 }}
                  label={{ value: 'Probability', angle: -90, position: 'insideLeft', fill: 'var(--ink-faint)', fontSize: 11 }}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--paper-raised)',
                    border: '1px solid var(--line)',
                    borderRadius: '14px',
                    color: 'var(--ink)',
                    fontSize: '0.85rem'
                  }}
                  cursor={{ fill: 'var(--wash)' }}
                  formatter={(value) => [safeToFixed(safeNumber(value, 0) * 100, 1) + '%', 'Probability']}
                />
                <Bar
                  dataKey="probability"
                  fill="url(#sessionGradient)"
                  radius={[6, 6, 0, 0]}
                >
                  {sessionProbsData.map((entry, index) => (
                    <Cell
                      key={`cell-${index}`}
                      fill={entry.isCurrentHour ? 'var(--clay)' : 'url(#sessionGradient)'}
                    />
                  ))}
                </Bar>
                <defs>
                  <linearGradient id="sessionGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.85} />
                    <stop offset="100%" stopColor="var(--chart-1)" stopOpacity={0.35} />
                  </linearGradient>
                </defs>
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Mood Trajectory Visualization */}
          <div className="mood-trajectory-card">
            <h2>Mood Trajectory (Last 24 Hours)</h2>
            {moodTrajectoryData.length > 0 ? (
            <ResponsiveContainer width="100%" height={300}>
              <LineChart data={moodTrajectoryData}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
                <XAxis
                  dataKey="time"
                  stroke="var(--line-strong)"
                  tick={{ fill: 'var(--ink-faint)', fontSize: 11 }}
                />
                <YAxis
                  yAxisId="left"
                  stroke="var(--line-strong)"
                  tick={{ fill: 'var(--ink-faint)', fontSize: 11 }}
                  label={{ value: 'Valence', angle: -90, position: 'insideLeft', fill: 'var(--ink-faint)', fontSize: 11 }}
                  domain={[0, 1]}
                />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  stroke="var(--line-strong)"
                  tick={{ fill: 'var(--ink-faint)', fontSize: 11 }}
                  label={{ value: 'Energy', angle: 90, position: 'insideRight', fill: 'var(--ink-faint)', fontSize: 11 }}
                  domain={[0, 1]}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--paper-raised)',
                    border: '1px solid var(--line)',
                    borderRadius: '14px',
                    color: 'var(--ink)',
                    fontSize: '0.85rem'
                  }}
                />
                <Legend wrapperStyle={{ color: 'var(--ink-faint)', fontSize: '0.8rem' }} />
                <Line
                  yAxisId="left"
                  type="monotone"
                  dataKey="valence"
                  stroke="var(--chart-1)"
                  strokeWidth={2}
                  dot={{ fill: 'var(--chart-1)', r: 3 }}
                  name="Valence"
                />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="energy"
                  stroke="var(--chart-3)"
                  strokeWidth={2}
                  dot={{ fill: 'var(--chart-3)', r: 3 }}
                  name="Energy"
                />
              </LineChart>
            </ResponsiveContainer>
            ) : (
              <div className="no-data-message">
                <p>No mood trajectory data available</p>
              </div>
            )}
          </div>

          {/* Mood Clusters Overview */}
          <div className="mood-clusters-card">
            <h2>Mood Clusters Overview</h2>
            <div className="clusters-grid">
              {visibleMoodClusters.map((cluster) => {
                const radarData = getClusterRadarData(cluster);
                const clusterColor = getMoodColor(cluster.cluster_id);
                
                return (
                  <div key={cluster.cluster_id} className="cluster-card" style={{ borderColor: clusterColor }}>
                    <div className="cluster-header">
                      <h3 style={{ color: clusterColor }}>{cluster.label}</h3>
                      <span className="cluster-id-badge" style={{ backgroundColor: clusterColor }}>
                        Cluster {cluster.cluster_id}
                      </span>
                    </div>
                    <div className="cluster-radar">
                      <ResponsiveContainer width="100%" height={200}>
                        <RadarChart data={radarData}>
                          <PolarGrid stroke="var(--chart-grid)" />
                          <PolarAngleAxis
                            dataKey="feature"
                            tick={{ fill: 'var(--ink-faint)', fontSize: 11 }}
                          />
                          <PolarRadiusAxis
                            angle={90}
                            domain={[0, 100]}
                            tick={{ fill: 'var(--ink-faint)', fontSize: 10 }}
                          />
                          <Radar
                            name="Features"
                            dataKey="value"
                            stroke={clusterColor}
                            fill={clusterColor}
                            fillOpacity={0.25}
                            strokeWidth={1.5}
                          />
                          <Tooltip
                            contentStyle={{
                              backgroundColor: 'var(--paper-raised)',
                              border: '1px solid var(--line)',
                              borderRadius: '14px',
                              color: 'var(--ink)',
                              fontSize: '0.85rem'
                            }}
                            formatter={(value) => [safeToFixed(safeNumber(value, 0), 1) + '%', 'Value']}
                          />
                        </RadarChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="cluster-features">
                      <div className="feature-list">
                        <div className="feature-item">
                          <span className="feature-name">Valence:</span>
                          <span className="feature-value">{safeToFixed(safeNumber(cluster.centroid?.valence, 0) * 100, 1)}%</span>
                        </div>
                        <div className="feature-item">
                          <span className="feature-name">Energy:</span>
                          <span className="feature-value">{safeToFixed(safeNumber(cluster.centroid?.energy, 0) * 100, 1)}%</span>
                        </div>
                        <div className="feature-item">
                          <span className="feature-name">Danceability:</span>
                          <span className="feature-value">{safeToFixed(safeNumber(cluster.centroid?.danceability, 0) * 100, 1)}%</span>
                        </div>
                        <div className="feature-item">
                          <span className="feature-name">Acousticness:</span>
                          <span className="feature-value">{safeToFixed(safeNumber(cluster.centroid?.acousticness, 0) * 100, 1)}%</span>
                        </div>
                        <div className="feature-item">
                          <span className="feature-name">Instrumentalness:</span>
                          <span className="feature-value">{safeToFixed(safeNumber(cluster.centroid?.instrumentalness, 0) * 100, 1)}%</span>
                        </div>
                        <div className="feature-item">
                          <span className="feature-name">Tempo:</span>
                          <span className="feature-value">{safeToFixed(safeNumber(cluster.centroid?.tempo_norm, 0) * 100, 1)}%</span>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Model Performance Metrics */}
          <div className="metrics-card">
            <h2>Model Performance Metrics</h2>
            <div className="metrics-content">
              <div className="metrics-summary">
                <div className="metric-stat">
                  <span className="metric-label">Training Tracks:</span>
                  <span className="metric-value">{safeNumber(data.metrics?.latest?.num_tracks, 0)}</span>
                </div>
                <div className="metric-stat">
                  <span className="metric-label">Training Sessions:</span>
                  <span className="metric-value">{safeNumber(data.metrics?.latest?.num_sessions, 0)}</span>
                </div>
              </div>
              <div className="metrics-details">
                <div className="model-metrics">
                  <h3>Mood Model</h3>
                  <div className="metric-row">
                    <span className="metric-label">Training Accuracy:</span>
                    <span className="metric-value good">
                      {safeToFixed(safeNumber(data.metrics?.latest?.mood_model?.train_accuracy, 0) * 100, 1)}%
                    </span>
                  </div>
                  <div className="metric-row">
                    <span className="metric-label">Validation Accuracy:</span>
                    <span className="metric-value good">
                      {safeToFixed(safeNumber(data.metrics?.latest?.mood_model?.val_accuracy, 0) * 100, 1)}%
                    </span>
                  </div>
                </div>
                <div className="model-metrics">
                  <h3>Session Model</h3>
                  <div className="metric-row">
                    <span className="metric-label">Training ROC-AUC:</span>
                    <span className="metric-value good">
                      {safeToFixed(safeNumber(data.metrics?.latest?.session_model?.train_roc_auc, 0), 3)}
                    </span>
                  </div>
                  <div className="metric-row">
                    <span className="metric-label">Validation ROC-AUC:</span>
                    <span className="metric-value good">
                      {safeToFixed(safeNumber(data.metrics?.latest?.session_model?.val_roc_auc, 0), 3)}
                    </span>
                  </div>
                  {data.metrics?.latest?.session_model?.calibration_error !== undefined && (
                    <div className="metric-row">
                      <span className="metric-label">Calibration Error:</span>
                      <span className="metric-value">
                        {safeToFixed(safeNumber(data.metrics.latest.session_model.calibration_error, 0), 4)}
                      </span>
                    </div>
                  )}
                  {data.metrics?.latest?.session_model?.val_pr_auc !== undefined && (
                    <div className="metric-row">
                      <span className="metric-label">Validation PR-AUC:</span>
                      <span className="metric-value">
                        {safeToFixed(safeNumber(data.metrics.latest.session_model.val_pr_auc, 0), 3)}
                      </span>
                    </div>
                  )}
                  {data.metrics?.latest?.session_model?.val_f1 !== undefined && (
                    <div className="metric-row">
                      <span className="metric-label">Validation F1:</span>
                      <span className="metric-value">
                        {safeToFixed(safeNumber(data.metrics.latest.session_model.val_f1, 0), 3)}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
