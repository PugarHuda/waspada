const ABOUT_CALLS = /scam|impersonat|caller|phone|text|code|bank|fake|pretend|fraud|imposter/i;

/** Pulls alert links out of the scraped page. Only FTC alert pages get through. */
export function parseAlerts(markdown: string): Array<{ title: string; url: string }> {
  const found = new Map<string, string>();
  const link = /(?<!!)\[([^\]\n]{12,160})\]\((https:\/\/consumer\.ftc\.gov\/consumer-alerts\/\d{4}\/[^)\s"]+)/g;
  for (const [, title, url] of markdown.matchAll(link)) {
    if (ABOUT_CALLS.test(title) && !found.has(url)) found.set(url, title.replace(/[*_\\]/g, "").trim());
  }
  return [...found].slice(0, 4).map(([url, title]) => ({ title, url }));
}
