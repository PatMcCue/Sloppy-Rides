// Anonymous play stats: where they go. Nothing is sent while `key` is empty.
// `key` is a PostHog *project* API key (starts with "phc_"). It is write-only and meant to sit in public web pages,
// so it is fine to commit. `host` is the ingestion host of the region the PostHog project lives in:
// US cloud https://us.i.posthog.com, EU cloud https://eu.i.posthog.com.
export const METRICS = {
  key: 'phc_shAfykz5r4L9kMhhWrNh7edpNCYbhur63MWoex2mr486', // project "Sloppy Rides" (PostHog US, id 815630), IPs discarded
  host: 'https://us.i.posthog.com',
  // builds that never report: the dev server and headless test runs would only muddy the numbers
  skip: { dev: true, webdriver: true },
};
