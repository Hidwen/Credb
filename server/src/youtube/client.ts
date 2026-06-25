import { google } from "googleapis";
import { env } from "../config.js";

export function youtubeOAuthClient(refreshToken: string) {
  const client = new google.auth.OAuth2(env.YOUTUBE_CLIENT_ID, env.YOUTUBE_CLIENT_SECRET);
  client.setCredentials({ refresh_token: refreshToken });
  return client;
}

export function youtubeDataClient(refreshToken: string) {
  return google.youtube({ version: "v3", auth: youtubeOAuthClient(refreshToken) });
}

export function youtubeAnalyticsClient(refreshToken: string) {
  return google.youtubeAnalytics({ version: "v2", auth: youtubeOAuthClient(refreshToken) });
}
