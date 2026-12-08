import LiveSiteRunner from '@/components/site/live-site-runner';

export default async function LiveSitePage({ params }: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await params;
  return <LiveSiteRunner siteId={siteId} mode="live" />;
}
