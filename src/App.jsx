import { useEffect, useState } from "react";
import "./App.css";
import ProjectionCanvas from "./components/ProjectionCanvas";
import { createAtmosphereState } from "./services/atmosphere";

const clientId = import.meta.env.VITE_SPOTIFY_CLIENT_ID;
const redirectUri = import.meta.env.VITE_REDIRECT_URI;

const scopes = [
  "user-read-currently-playing",
  "user-read-playback-state"
];

const SPOTIFY_TOKEN_URL = "https://accounts.spotify.com/api/token";
const CURRENTLY_PLAYING_URL =
  "https://api.spotify.com/v1/me/player/currently-playing?additional_types=track";
const PLAYBACK_STATE_URL = "https://api.spotify.com/v1/me/player";

const lookOptions = [
  { value: "neon", label: "Neon" },
  { value: "sunset", label: "Sunset" },
  { value: "ocean", label: "Ocean" },
  { value: "mono", label: "Monochrome" }
];

const formOptions = [
  { value: "particles", label: "Particles" },
  { value: "liquid", label: "Liquid" },
  { value: "geometry", label: "Geometry" },
  { value: "organic", label: "Organic" }
];

function generateRandomString(length) {
  const possible = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  const values = crypto.getRandomValues(new Uint8Array(length));
  return values.reduce((acc, x) => acc + possible[x % possible.length], "");
}

async function sha256(plain) {
  const encoder = new TextEncoder();
  const data = encoder.encode(plain);
  return await crypto.subtle.digest("SHA-256", data);
}

function base64encode(input) {
  return btoa(String.fromCharCode(...new Uint8Array(input)))
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

function getAtmosphereTags(atmosphere) {
  const scores = atmosphere.scores;
  const energyTag = scores.energy > 0.72 ? "High Energy" : scores.energy > 0.5 ? "Medium Energy" : "Low Energy";
  const moodTag = scores.valence > 0.65 ? "Warm" : scores.valence < 0.35 ? "Dark" : "Energetic";
  const movementTag =
    scores.danceability > 0.65 ? "Rhythmic" : atmosphere.movement[0].toUpperCase() + atmosphere.movement.slice(1);

  return [moodTag, movementTag, energyTag];
}

async function loginWithSpotify() {
  const codeVerifier = generateRandomString(64);
  const hashed = await sha256(codeVerifier);
  const codeChallenge = base64encode(hashed);

  localStorage.setItem("code_verifier", codeVerifier);

  const authUrl = new URL("https://accounts.spotify.com/authorize");
  authUrl.searchParams.append("client_id", clientId);
  authUrl.searchParams.append("response_type", "code");
  authUrl.searchParams.append("redirect_uri", redirectUri);
  authUrl.searchParams.append("scope", scopes.join(" "));
  authUrl.searchParams.append("code_challenge_method", "S256");
  authUrl.searchParams.append("code_challenge", codeChallenge);

  window.location.href = authUrl.toString();
}

async function getAccessToken(code) {
  const codeVerifier = localStorage.getItem("code_verifier");

  const body = new URLSearchParams({
    client_id: clientId,
    grant_type: "authorization_code",
    code,
    redirect_uri: redirectUri,
    code_verifier: codeVerifier
  });

  const response = await fetch(SPOTIFY_TOKEN_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded"
    },
    body
  });

  const data = await response.json();

  console.log("TOKEN RESPONSE STATUS:", response.status);
  console.log("TOKEN RESPONSE DATA:", data);

  if (!data.access_token) {
    console.error("Kein Access Token erhalten:", data);
    return null;
  }

  saveTokenData(data);
  return data.access_token;
}

function saveTokenData(data) {
  localStorage.setItem("access_token", data.access_token);

  if (data.refresh_token) {
    localStorage.setItem("refresh_token", data.refresh_token);
  }

  if (data.expires_in) {
    localStorage.setItem(
      "expires_at",
      String(Date.now() + data.expires_in * 1000)
    );
  }
}

async function refreshAccessToken() {
  const refreshToken = localStorage.getItem("refresh_token");

  if (!refreshToken) {
    return null;
  }

  const body = new URLSearchParams({
    client_id: clientId,
    grant_type: "refresh_token",
    refresh_token: refreshToken
  });

  const response = await fetch(SPOTIFY_TOKEN_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded"
    },
    body
  });

  const data = await response.json();

  if (!response.ok || !data.access_token) {
    localStorage.removeItem("access_token");
    localStorage.removeItem("refresh_token");
    localStorage.removeItem("expires_at");
    return null;
  }

  saveTokenData(data);
  return data.access_token;
}

async function getValidAccessToken() {
  const storedToken = localStorage.getItem("access_token");
  const expiresAt = Number(localStorage.getItem("expires_at") || 0);

  if (storedToken && (!expiresAt || Date.now() < expiresAt - 60000)) {
    return storedToken;
  }

  return await refreshAccessToken();
}

async function fetchSpotifyJson(url, token) {
  const response = await fetch(url, {
    headers: {
      Authorization: `Bearer ${token}`
    }
  });

  if (response.status === 204) {
    return { status: response.status, data: null };
  }

  if (response.status === 401) {
    return { status: response.status, data: null };
  }

  const data = await response.json();
  return { status: response.status, data };
}

async function getCurrentlyPlaying(token) {
  const current = await fetchSpotifyJson(CURRENTLY_PLAYING_URL, token);

  if (current.status === 200 && current.data?.item) {
    return current;
  }

  const playback = await fetchSpotifyJson(PLAYBACK_STATE_URL, token);

  if (playback.status === 200 && playback.data?.item) {
    return playback;
  }

  return current.status === 204 ? playback : current;
}

export default function App() {
  const [token, setToken] = useState(localStorage.getItem("access_token"));
  const [track, setTrack] = useState(null);
  const [isLoadingTrack, setIsLoadingTrack] = useState(false);
  const [playbackMessage, setPlaybackMessage] = useState("");
  const [visualControls, setVisualControls] = useState({
    colorTheme: "neon",
    shapeStyle: "particles",
    pattern: "soft"
  });
  const [isProjectionMode, setIsProjectionMode] = useState(false);

  const atmosphere = createAtmosphereState(track);
  const atmosphereTags = getAtmosphereTags(atmosphere);

  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const code = urlParams.get("code");

    if (code && !token) {
      getAccessToken(code).then((newToken) => {
        setToken(newToken);
        window.history.replaceState({}, document.title, "/");
      });
    }
  }, [token]);

  async function loadCurrentTrack() {
    setIsLoadingTrack(true);
    setPlaybackMessage("");

    try {
      let currentToken = await getValidAccessToken();

      if (!currentToken) {
        setToken(null);
        setTrack(null);
        setPlaybackMessage("Spotify session expired. Connect Spotify again.");
        return;
      }

      let result = await getCurrentlyPlaying(currentToken);

      if (result.status === 401) {
        currentToken = await refreshAccessToken();
        setToken(currentToken);

        if (!currentToken) {
          setTrack(null);
          setPlaybackMessage("Spotify session expired. Connect Spotify again.");
          return;
        }

        result = await getCurrentlyPlaying(currentToken);
      }

      console.log("SPOTIFY STATUS:", result.status);
      console.log("SPOTIFY DATA:", result.data);

      if (result.status === 204 || !result.data?.item) {
        setTrack(null);
        setPlaybackMessage(
          "No active Spotify playback found. Start a song in Spotify first."
        );
        return;
      }

      if (!result.data.is_playing) {
        setPlaybackMessage("Spotify found this song, but it is paused.");
      }

      setTrack(result.data);
    } catch (error) {
      console.error("Spotify playback lookup failed:", error);
      setTrack(null);
      setPlaybackMessage("Could not load Spotify playback right now.");
    } finally {
      setIsLoadingTrack(false);
    }
  }

  function enterProjectionMode() {
    setIsProjectionMode(true);

    setTimeout(() => {
      const element = document.documentElement;

      if (element.requestFullscreen) {
        element.requestFullscreen();
      }
    }, 100);
  }

  function exitProjectionMode() {
    setIsProjectionMode(false);

    if (document.fullscreenElement) {
      document.exitFullscreen();
    }
  }

  function updateVisualControl(key, value) {
    setVisualControls((currentControls) => ({
      ...currentControls,
      [key]: value
    }));
  }

  if (isProjectionMode && atmosphere) {
    return (
      <main className="projection-page">
        <button className="exit-button" onClick={exitProjectionMode}>
          Exit Projection
        </button>

        <ProjectionCanvas
          atmosphere={atmosphere}
          controls={visualControls}
          isFullscreen={true}
        />
      </main>
    );
  }

  return (
    <main className="app">
      <section className="aura-panel">
        <header className="aura-header">
          <h1>AURA</h1>
          <p className="spotify-status">
            {token ? "Spotify Connected ✓" : "Connect Spotify to begin"}
          </p>
        </header>

        <div className="section-divider" />

        {!token ? (
          <button className="primary-action" onClick={loginWithSpotify}>
            Connect Spotify
          </button>
        ) : (
          <>
            <section className="atmosphere-section">
              <p className="section-label">Current Atmosphere</p>
              <h2>{atmosphere.mode}</h2>
              <div className="atmosphere-tags">
                {atmosphereTags.map((tag) => (
                  <span key={tag}>{tag}</span>
                ))}
              </div>

              {track?.item ? (
                <p className="track-line">
                  {track.item.name} · {track.item.artists?.map((artist) => artist.name).join(", ")}
                </p>
              ) : (
                <p className="track-line">
                  {playbackMessage || "No song loaded yet"}
                </p>
              )}

              <button className="ghost-action" onClick={loadCurrentTrack}>
                {isLoadingTrack ? "Syncing..." : "Sync Current Song"}
              </button>
            </section>

            <div className="section-divider" />

            <section className="choice-section">
              <p className="section-label">Look</p>
              <div className="choice-list">
                {lookOptions.map((option) => (
                  <button
                    className={`choice-button${visualControls.colorTheme === option.value ? " is-selected" : ""}`}
                    key={option.value}
                    onClick={() => updateVisualControl("colorTheme", option.value)}
                  >
                    <span />
                    {option.label}
                  </button>
                ))}
              </div>
            </section>

            <div className="section-divider" />

            <section className="choice-section">
              <p className="section-label">Form</p>
              <div className="choice-list">
                {formOptions.map((option) => (
                  <button
                    className={`choice-button${visualControls.shapeStyle === option.value ? " is-selected" : ""}`}
                    key={option.value}
                    onClick={() => updateVisualControl("shapeStyle", option.value)}
                  >
                    <span />
                    {option.label}
                  </button>
                ))}
              </div>
            </section>

            <div className="section-divider" />

            <section className="choice-section">
              <p className="section-label">Behaviour</p>
              <div className="choice-list">
                <button className="choice-button is-selected">
                  <span />
                  AI Controlled
                </button>
              </div>
            </section>

            <div className="section-divider" />

            <button className="project-button" onClick={enterProjectionMode}>
              Project
            </button>

            <ProjectionCanvas atmosphere={atmosphere} controls={visualControls} />
          </>
        )}
      </section>
    </main>
  );
}
