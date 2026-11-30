const configuredApiUrl = process.env.EXPO_PUBLIC_API_URL?.trim();

export const API_BASE_URL = (configuredApiUrl || "https://api.pryzm.ca").replace(/\/$/, "");

const fixtureDataValue = process.env.EXPO_PUBLIC_FIXTURE_DATA?.trim().toLowerCase();

// Production API mode is the default. Fixtures are an explicit visual-demo opt-in.
export const FIXTURE_DATA_ENABLED = fixtureDataValue === "true";