import { NextResponse } from 'next/server';

export async function GET(
  request: Request,
  context: { params: Promise<{ siteId: string }> }
) {
  const { siteId } = await context.params;
  const { searchParams } = new URL(request.url);
  const resource = searchParams.get('resource') || 'all';

  return NextResponse.json({
    siteId,
    resource,
    storageMode: 'client-indexeddb',
    note: 'CanvasCraft currently stores site CMS, products, and pages in browser IndexedDB. Connect Firestore/Postgres cloud sync later to serve public remote requests from this endpoint.',
    schema: {
      endpoints: [
        `/api/headless/${siteId}?resource=cms`,
        `/api/headless/${siteId}?resource=products`,
        `/api/headless/${siteId}?resource=pages`,
      ],
    },
  });
}
