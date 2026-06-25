function clamp(value) {
  return Math.max(0, Math.min(1, value));
}

function keywordScore(text, keywords) {
  return keywords.some((word) => text.includes(word)) ? 0.25 : 0;
}

export function createAtmosphereState(track) {
  const song = track?.item?.name?.toLowerCase() || "";
  const artists =
    track?.item?.artists?.map((artist) => artist.name).join(" ").toLowerCase() || "";
  const text = `${song} ${artists}`;

  const popularity = track?.item?.popularity
    ? track.item.popularity / 100
    : 0.5;

  const energy = clamp(
    0.45 +
      popularity * 0.25 +
      keywordScore(text, ["club", "dance", "party", "fire", "rush", "hot"])
  );

  const danceability = clamp(
    0.45 +
      keywordScore(text, ["dance", "move", "groove", "beat", "rhythm", "rush"])
  );

  const valence = clamp(
    0.45 +
      keywordScore(text, ["love", "sun", "summer", "happy", "sweet", "gold"]) -
      keywordScore(text, ["dark", "sad", "blue", "ghost", "night", "shadow"])
  );

  const intensity = clamp((energy + danceability) / 2);

  let mode = "Pulse";
  let color = "#FF4A4A";
  let movement = "rhythmic";
  let description = "energetic, social, rhythmic";

  if (energy < 0.45 && valence < 0.55) {
    mode = "Dream";
    color = "#6D5CFF";
    movement = "floating";
    description = "soft, slow, atmospheric";
  }

  if (valence > 0.65 && energy < 0.75) {
    mode = "Organic";
    color = "#44FFD2";
    movement = "fluid";
    description = "warm, organic, emotional";
  }

  if (energy > 0.75 && danceability > 0.6) {
    mode = "Pulse";
    color = "#FF4A4A";
    movement = "rhythmic";
    description = "fast, energetic, social";
  }

  if (valence < 0.35 && intensity > 0.55) {
    mode = "Ritual";
    color = "#B35CFF";
    movement = "hypnotic";
    description = "dark, repetitive, immersive";
  }

  return {
    mode,
    color,
    speed: intensity,
    density: energy,
    movement,
    description,
    scores: {
      energy: Number(energy.toFixed(2)),
      danceability: Number(danceability.toFixed(2)),
      valence: Number(valence.toFixed(2)),
      intensity: Number(intensity.toFixed(2))
    }
  };
}