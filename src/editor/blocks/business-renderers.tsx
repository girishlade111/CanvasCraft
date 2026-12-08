"use client";

import { useEffect, useState } from 'react';
import type {
  BlogFeedProps,
  BookingProps,
  CommentItem,
  FormProps,
  MemberPortalProps,
  NewsletterProps,
  ProductGridProps,
  SiteMember,
} from '@/lib/editor-types';
import { uid } from '@/lib/editor-data';
import { hashPassword, needsRehash, verifyPassword } from '@/lib/member-auth';
import { sanitizeHtml, sanitizeImageUrl } from '@/lib/sanitize';
import { storage } from '@/lib/storage/idb';
import { runWorkflowsForTrigger } from '@/lib/workflow-engine';
import type { TypedBlockRenderProps } from '@/editor/rendering/render-contract';

export function FormRenderer({ block, props: p, resolved, ctx }: TypedBlockRenderProps<FormProps>) {
  const { theme, project, editable, mode, sandbox, canPersist, onTrackEvent } = ctx;
  const [sent, setSent] = useState(false);
  const [formStep, setFormStep] = useState(1);
  const [formValues, setFormValues] = useState<Record<string, unknown>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);

  const fields = p.fields || [
    { id: '1', name: 'name', label: 'Name', type: 'text', required: true, step: 1 },
    { id: '2', name: 'email', label: 'Email', type: 'email', required: true, step: 1 },
    { id: '3', name: 'message', label: 'Message', type: 'textarea', required: true, step: 1 },
  ];
  const isMulti = Boolean(p.multiStep);
  const maxStep = isMulti ? Math.max(...fields.map((f) => Number(f.step) || 1), 1) : 1;
  const visibleFields = isMulti ? fields.filter((f) => (Number(f.step) || 1) === formStep) : fields;

  const handleFormSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (editable) return;
    setSubmitError(null);
    if (isMulti && formStep < maxStep) {
      setFormStep((s) => s + 1);
      return;
    }
    if (project && canPersist) {
      const res = await storage.saveSubmission({
        id: uid('subm'),
        siteId: project.id,
        formId: block.id,
        formTitle: p.title || 'Contact Form',
        data: formValues,
        alertEmail: p.recipient || undefined,
        alertSentSimulated: Boolean(p.recipient),
        createdAt: Date.now(),
      });
      if (!res.ok) {
        setSubmitError(res.error || 'Could not save submission.');
        return;
      }
      await runWorkflowsForTrigger(project, 'form_submit', formValues, { sandbox });
      onTrackEvent?.('conversion', `Form: ${p.title}`);
    }
    setSent(true);
    setFormValues({});
    setFormStep(1);
  };

  return (
    <div className={resolved.surfaceClassName} style={{ maxWidth: theme.maxWidth, margin: '0 auto', ...resolved.domWrap }}>
      <h3 style={{ fontSize: 26, fontWeight: 500, margin: '0 0 18px' }}>{p.title}</h3>
      {isMulti && (
        <div style={{ fontSize: 12, opacity: 0.7, marginBottom: 12 }}>
          Step {formStep} of {maxStep}
        </div>
      )}
      <form onSubmit={handleFormSubmit} style={{ display: 'grid', gap: 12, maxWidth: 500 }}>
        {visibleFields.map((f) => (
          <label key={f.id || f.name} style={{ display: 'grid', gap: 5, fontSize: 13 }}>
            <span>
              {f.label}
              {f.required ? ' *' : ''}
            </span>
            {f.type === 'textarea' ? (
              <textarea
                required={mode !== 'editor' && f.required}
                rows={3}
                value={String(formValues[f.name] || '')}
                onChange={(e) => setFormValues((v) => ({ ...v, [f.name]: e.target.value }))}
                placeholder={f.placeholder || ''}
                style={{ padding: 10, borderRadius: resolved.radius, border: `1px solid ${theme.muted}44`, background: 'transparent' }}
              />
            ) : f.type === 'select' ? (
              <select
                value={String(formValues[f.name] || f.options?.[0] || '')}
                onChange={(e) => setFormValues((v) => ({ ...v, [f.name]: e.target.value }))}
                style={{ height: 40, padding: '0 12px', borderRadius: resolved.radius, border: `1px solid ${theme.muted}44`, background: theme.surface }}
              >
                {(f.options || []).map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            ) : f.type === 'radio' ? (
              <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                {(f.options || ['Option A', 'Option B']).map((opt) => (
                  <label key={opt} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <input
                      type="radio"
                      name={f.name}
                      value={opt}
                      checked={formValues[f.name] === opt}
                      onChange={() => setFormValues((v) => ({ ...v, [f.name]: opt }))}
                    />
                    <span>{opt}</span>
                  </label>
                ))}
              </div>
            ) : f.type === 'checkbox' ? (
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <input
                  type="checkbox"
                  checked={Boolean(formValues[f.name])}
                  onChange={(e) => setFormValues((v) => ({ ...v, [f.name]: e.target.checked }))}
                />
                <span>{f.placeholder || 'Yes'}</span>
              </div>
            ) : f.type === 'file' ? (
              <input
                type="file"
                onChange={(e) => setFormValues((v) => ({ ...v, [f.name]: e.target.files?.[0]?.name || '' }))}
                style={{ fontSize: 13 }}
              />
            ) : (
              <input
                type={f.type || 'text'}
                required={mode !== 'editor' && f.required}
                value={String(formValues[f.name] || '')}
                onChange={(e) => setFormValues((v) => ({ ...v, [f.name]: e.target.value }))}
                placeholder={f.placeholder || ''}
                style={{ height: 40, padding: '0 12px', borderRadius: resolved.radius, border: `1px solid ${theme.muted}44`, background: 'transparent' }}
              />
            )}
          </label>
        ))}
        <div style={{ display: 'flex', gap: 8 }}>
          {isMulti && formStep > 1 && (
            <button
              type="button"
              onClick={() => setFormStep((s) => s - 1)}
              style={{ height: 40, padding: '0 16px', borderRadius: resolved.btnRadius, border: `1px solid ${theme.muted}44` }}
            >
              Back
            </button>
          )}
          <button
            type="submit"
            style={{
              height: 40,
              padding: '0 20px',
              borderRadius: resolved.btnRadius,
              border: 0,
              background: theme.primary,
              color: '#fff',
              fontSize: 14,
              cursor: 'pointer',
            }}
          >
            {isMulti && formStep < maxStep ? 'Next Step' : p.buttonLabel || 'Send'}
          </button>
        </div>
        {sent && (
          <p style={{ fontSize: 13, color: theme.primary }}>
            {sandbox ? 'Local preview: form submission simulated (not saved).' : p.successMessage || 'Submission saved to site inbox.'}
          </p>
        )}
        {submitError && (
          <p role="alert" style={{ fontSize: 12, color: '#c4242a' }}>
            {submitError}
          </p>
        )}
      </form>
    </div>
  );
}

export function NewsletterRenderer({ props: p, resolved, ctx }: TypedBlockRenderProps<NewsletterProps>) {
  const { theme, project, editable, mode, sandbox, canPersist, onTrackEvent } = ctx;
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  return (
    <div className={resolved.surfaceClassName} style={{ maxWidth: theme.maxWidth, margin: '0 auto', ...resolved.domWrap }}>
      <div style={{ padding: 28, borderRadius: resolved.radius, border: `1px solid ${theme.muted}33`, background: theme.surface }}>
        <h3 style={{ margin: '0 0 6px', fontSize: 22 }}>{p.title}</h3>
        <p style={{ margin: '0 0 16px', fontSize: 14, opacity: 0.75 }}>{p.subtitle}</p>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (editable || !project) return;
            setSubmitError(null);
            const clean = email.trim();
            if (!clean) return;
            if (canPersist) {
              const res = await storage.saveSubscriber({
                id: uid('sub'),
                siteId: project.id,
                email: clean,
                source: 'newsletter-block',
                createdAt: Date.now(),
              });
              if (!res.ok) {
                setSubmitError(res.error || 'Could not save subscription.');
                return;
              }
              await runWorkflowsForTrigger(project, 'newsletter_subscribe', { email: clean }, { sandbox });
              onTrackEvent?.('conversion', 'Newsletter Subscribe');
            }
            setSent(true);
            setEmail('');
          }}
          style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}
        >
          <input
            type="email"
            required={mode !== 'editor'}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={p.placeholder}
            style={{
              flex: 1,
              minWidth: 210,
              height: 40,
              padding: '0 12px',
              borderRadius: resolved.radius,
              border: `1px solid ${theme.muted}44`,
              background: 'transparent',
            }}
          />
          <button
            type="submit"
            style={{
              height: 40,
              padding: '0 18px',
              borderRadius: resolved.btnRadius,
              border: 0,
              background: theme.primary,
              color: '#fff',
              cursor: 'pointer',
              fontSize: 14,
            }}
          >
            {p.buttonLabel}
          </button>
        </form>
        {sent && (
          <p style={{ fontSize: 13, color: theme.primary, marginTop: 10 }}>
            {sandbox ? 'Local preview: subscription simulated.' : 'Subscribed!'}
          </p>
        )}
        {submitError && (
          <p role="alert" style={{ fontSize: 12, color: '#c4242a', marginTop: 8 }}>
            {submitError}
          </p>
        )}
      </div>
    </div>
  );
}

export function ProductGridRenderer({ props: p, resolved, ctx }: TypedBlockRenderProps<ProductGridProps>) {
  const { theme, project, editable, onAddToCart, onTrackEvent } = ctx;
  const [shopCat, setShopCat] = useState('All');
  const products = (project?.products || []).filter((pr) => pr.active);
  const categories = ['All', ...Array.from(new Set(products.map((pr) => pr.category)))];
  const visible = shopCat === 'All' ? products : products.filter((pr) => pr.category === shopCat);

  return (
    <div id="shop" className={resolved.surfaceClassName} style={{ maxWidth: theme.maxWidth, margin: '0 auto', ...resolved.domWrap }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 20 }}>
        <h3 style={{ margin: 0, fontSize: 26 }}>{p.title}</h3>
        {p.showFilter && (
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShopCat(cat);
                }}
                style={{
                  padding: '5px 12px',
                  borderRadius: 999,
                  border: `1px solid ${shopCat === cat ? theme.primary : `${theme.muted}33`}`,
                  background: shopCat === cat ? theme.primary : 'transparent',
                  color: shopCat === cat ? '#fff' : 'inherit',
                  fontSize: 12,
                  cursor: 'pointer',
                }}
              >
                {cat}
              </button>
            ))}
          </div>
        )}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: 20 }}>
        {visible.map((pr) => {
          const prImg = sanitizeImageUrl(pr.image);
          return (
            <div key={pr.id} style={{ border: `1px solid ${theme.muted}33`, borderRadius: resolved.radius, overflow: 'hidden', background: theme.surface }}>
              {prImg && <img src={prImg} alt={pr.title} style={{ width: '100%', aspectRatio: '4 / 3', objectFit: 'cover', display: 'block' }} />}
              <div style={{ padding: 16 }}>
                <div style={{ fontSize: 11, opacity: 0.65 }}>
                  {pr.category} {pr.isDigital ? '| Digital' : ''}
                </div>
                <div style={{ fontWeight: 600, fontSize: 16, marginTop: 4 }}>{pr.title}</div>
                <p style={{ fontSize: 13, opacity: 0.75, margin: '6px 0 14px' }}>{pr.description}</p>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div>
                    <strong style={{ fontSize: 16 }}>
                      {pr.currency}
                      {pr.price}
                    </strong>
                    {pr.compareAtPrice && (
                      <span style={{ marginLeft: 6, textDecoration: 'line-through', opacity: 0.5, fontSize: 13 }}>
                        {pr.currency}
                        {pr.compareAtPrice}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (editable) return;
                      onAddToCart?.(pr, pr.variants[0]?.name);
                      onTrackEvent?.('click', `Add to Cart: ${pr.title}`);
                    }}
                    style={{
                      height: 34,
                      padding: '0 14px',
                      borderRadius: resolved.btnRadius,
                      border: 0,
                      background: theme.primary,
                      color: '#fff',
                      fontSize: 13,
                      cursor: 'pointer',
                    }}
                  >
                    Add to cart
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function BlogFeedRenderer({ props: p, resolved, ctx }: TypedBlockRenderProps<BlogFeedProps>) {
  const { theme, project, editable, mode, canPersist } = ctx;
  const [blogSearch, setBlogSearch] = useState('');
  const [blogCat, setBlogCat] = useState('All');
  const [openPostId, setOpenPostId] = useState<string | null>(null);
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [commentAuthor, setCommentAuthor] = useState('');
  const [commentEmail, setCommentEmail] = useState('');
  const [commentBody, setCommentBody] = useState('');
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    if (!openPostId || !project) return;
    storage.listComments(project.id).then((list) => {
      setComments(list.filter((c) => c.itemId === openPostId && (mode === 'editor' || c.status === 'approved')));
    });
  }, [openPostId, project, mode]);

  const posts = (project?.cmsItems || []).filter((item) => item.published && (!p.collectionId || item.collectionId === p.collectionId));
  const cats = ['All', ...Array.from(new Set(posts.map((i) => i.category)))];
  const filtered = posts.filter(
    (item) =>
      (blogCat === 'All' || item.category === blogCat) &&
      (!blogSearch.trim() ||
        item.title.toLowerCase().includes(blogSearch.toLowerCase()) ||
        item.tags.some((t) => t.toLowerCase().includes(blogSearch.toLowerCase())))
  );
  const activePost = openPostId ? posts.find((x) => x.id === openPostId) : null;

  if (activePost) {
    return (
      <div className={resolved.surfaceClassName} style={{ maxWidth: theme.maxWidth, margin: '0 auto', ...resolved.domWrap }}>
        <button
          type="button"
          onClick={() => setOpenPostId(null)}
          style={{ marginBottom: 16, padding: '6px 12px', borderRadius: resolved.radius, border: `1px solid ${theme.muted}44`, cursor: 'pointer', fontSize: 13 }}
        >
          Back to all posts
        </button>
        <article style={{ maxWidth: 740 }}>
          <div style={{ fontSize: 12, color: theme.primary, fontWeight: 600 }}>{activePost.category}</div>
          <h2 style={{ fontSize: 32, margin: '8px 0' }}>{activePost.title}</h2>
          <div style={{ fontSize: 13, opacity: 0.7, marginBottom: 20 }}>
            By {activePost.author} | {activePost.tags.map((t) => `#${t}`).join(' ')}
          </div>
          {sanitizeImageUrl(activePost.coverImage) && (
            <img src={sanitizeImageUrl(activePost.coverImage)} alt={activePost.title} style={{ width: '100%', borderRadius: resolved.radius, marginBottom: 20 }} />
          )}
          <div style={{ lineHeight: 1.7 }} dangerouslySetInnerHTML={{ __html: sanitizeHtml(activePost.content) }} />
        </article>

        {p.showComments !== false && project && (
          <div style={{ marginTop: 40, paddingTop: 24, borderTop: `1px solid ${theme.muted}33`, maxWidth: 640 }}>
            <h4 style={{ margin: '0 0 14px' }}>Comments ({comments.length})</h4>
            <div style={{ display: 'grid', gap: 10, marginBottom: 20 }}>
              {comments.map((cm) => (
                <div key={cm.id} style={{ padding: 12, borderRadius: resolved.radius, border: `1px solid ${theme.muted}22`, background: theme.surface }}>
                  <div style={{ fontWeight: 600, fontSize: 13 }}>{cm.authorName}</div>
                  <p style={{ margin: '4px 0 0', fontSize: 13 }}>{cm.body}</p>
                </div>
              ))}
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!commentBody.trim()) return;
                const c: CommentItem = {
                  id: uid('cmt'),
                  siteId: project.id,
                  itemId: activePost.id,
                  itemTitle: activePost.title,
                  authorName: commentAuthor || 'Guest',
                  authorEmail: commentEmail,
                  body: commentBody,
                  status: 'approved',
                  createdAt: Date.now(),
                };
                if (canPersist) {
                  const res = await storage.saveComment(c);
                  if (!res.ok) {
                    setSubmitError(res.error || 'Could not save comment.');
                    return;
                  }
                }
                setSubmitError(null);
                setComments((prev) => [...prev, c]);
                setCommentBody('');
              }}
              style={{ display: 'grid', gap: 8 }}
            >
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <input required placeholder="Your name" value={commentAuthor} onChange={(e) => setCommentAuthor(e.target.value)} style={{ height: 36, padding: '0 10px', borderRadius: resolved.radius, border: `1px solid ${theme.muted}44` }} />
                <input type="email" placeholder="Email (optional)" value={commentEmail} onChange={(e) => setCommentEmail(e.target.value)} style={{ height: 36, padding: '0 10px', borderRadius: resolved.radius, border: `1px solid ${theme.muted}44` }} />
              </div>
              <textarea required rows={3} placeholder="Write a comment..." value={commentBody} onChange={(e) => setCommentBody(e.target.value)} style={{ padding: 10, borderRadius: resolved.radius, border: `1px solid ${theme.muted}44` }} />
              <button type="submit" style={{ width: 'fit-content', height: 36, padding: '0 16px', borderRadius: resolved.btnRadius, border: 0, background: theme.primary, color: '#fff', cursor: 'pointer', fontSize: 13 }}>
                Post Comment
              </button>
              {submitError && <p role="alert" style={{ fontSize: 12, color: '#c4242a' }}>{submitError}</p>}
            </form>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className={resolved.surfaceClassName} style={{ maxWidth: theme.maxWidth, margin: '0 auto', ...resolved.domWrap }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 20 }}>
        <h3 style={{ margin: 0, fontSize: 26 }}>{p.title}</h3>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {p.showSearch !== false && (
            <input value={blogSearch} onChange={(e) => setBlogSearch(e.target.value)} placeholder="Filter posts..." style={{ height: 34, padding: '0 10px', borderRadius: resolved.radius, border: `1px solid ${theme.muted}44`, fontSize: 13 }} />
          )}
          {cats.map((c) => (
            <button
              key={c}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setBlogCat(c);
              }}
              style={{
                padding: '4px 12px',
                borderRadius: 999,
                border: `1px solid ${blogCat === c ? theme.primary : `${theme.muted}33`}`,
                background: blogCat === c ? theme.primary : 'transparent',
                color: blogCat === c ? '#fff' : 'inherit',
                fontSize: 12,
                cursor: 'pointer',
              }}
            >
              {c}
            </button>
          ))}
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: 22 }}>
        {filtered.map((post) => {
          const cover = sanitizeImageUrl(post.coverImage);
          return (
            <article key={post.id} style={{ border: `1px solid ${theme.muted}33`, borderRadius: resolved.radius, overflow: 'hidden', background: theme.surface }}>
              {cover && <img src={cover} alt={post.title} style={{ width: '100%', aspectRatio: '16 / 10', objectFit: 'cover', display: 'block' }} />}
              <div style={{ padding: 16 }}>
                <span style={{ fontSize: 11, fontWeight: 600, color: theme.primary }}>{post.category}</span>
                <h4 style={{ margin: '6px 0 8px', fontSize: 18 }}>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!editable) setOpenPostId(post.id);
                    }}
                    style={{ textAlign: 'left', background: 'none', border: 0, padding: 0, cursor: 'pointer', color: 'inherit', fontWeight: 600 }}
                  >
                    {post.title}
                  </button>
                </h4>
                <p style={{ margin: 0, fontSize: 13, opacity: 0.75, lineHeight: 1.5 }}>{post.excerpt}</p>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}

export function BookingRenderer({ props: p, resolved, ctx }: TypedBlockRenderProps<BookingProps>) {
  const { theme, project, editable, mode, sandbox, canPersist, onTrackEvent } = ctx;
  const services = project?.bookingServices || [];
  const slots = ['09:30 AM', '11:00 AM', '02:00 PM', '04:30 PM'];
  const [bookingServiceId, setBookingServiceId] = useState(services[0]?.id || '');
  const [bookingDate, setBookingDate] = useState(() => new Date(Date.now() + 86400000).toISOString().slice(0, 10));
  const [bookingSlot, setBookingSlot] = useState('10:00 AM');
  const [bkName, setBkName] = useState('');
  const [bkEmail, setBkEmail] = useState('');
  const [bookingDone, setBookingDone] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  return (
    <div id="booking" className={resolved.surfaceClassName} style={{ maxWidth: theme.maxWidth, margin: '0 auto', ...resolved.domWrap }}>
      <div style={{ padding: 24, borderRadius: resolved.radius, border: `1px solid ${theme.muted}33`, background: theme.surface }}>
        <h3 style={{ margin: '0 0 6px', fontSize: 24 }}>{p.title}</h3>
        <p style={{ margin: '0 0 18px', fontSize: 14, opacity: 0.75 }}>{p.subtitle}</p>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (editable || !project) return;
            setSubmitError(null);
            const srv = services.find((sv) => sv.id === bookingServiceId) || services[0];
            if (canPersist) {
              const res = await storage.saveBooking({
                id: uid('bk'),
                siteId: project.id,
                serviceId: srv?.id || 'default',
                serviceName: srv?.name || 'Session',
                date: bookingDate,
                timeSlot: bookingSlot,
                customerName: bkName || 'Guest',
                customerEmail: bkEmail,
                status: 'confirmed',
                createdAt: Date.now(),
              });
              if (!res.ok) {
                setSubmitError(res.error || 'Could not save booking.');
                return;
              }
              await runWorkflowsForTrigger(
                project,
                'booking_created',
                { service: srv?.name, date: bookingDate, timeSlot: bookingSlot, name: bkName, email: bkEmail },
                { sandbox }
              );
              onTrackEvent?.('conversion', `Booking: ${srv?.name}`);
            }
            setBookingDone(true);
          }}
          style={{ display: 'grid', gap: 12, maxWidth: 500 }}
        >
          <select value={bookingServiceId} onChange={(e) => setBookingServiceId(e.target.value)} style={{ height: 40, padding: '0 12px', borderRadius: resolved.radius, border: `1px solid ${theme.muted}44`, background: theme.surface }}>
            {services.map((sv) => (
              <option key={sv.id} value={sv.id}>
                {sv.name} ({sv.durationMin}m {sv.price > 0 ? `- $${sv.price}` : '- Free'})
              </option>
            ))}
          </select>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <input type="date" value={bookingDate} onChange={(e) => setBookingDate(e.target.value)} style={{ height: 40, padding: '0 10px', borderRadius: resolved.radius, border: `1px solid ${theme.muted}44` }} />
            <select value={bookingSlot} onChange={(e) => setBookingSlot(e.target.value)} style={{ height: 40, padding: '0 10px', borderRadius: resolved.radius, border: `1px solid ${theme.muted}44`, background: theme.surface }}>
              {slots.map((sl) => (
                <option key={sl} value={sl}>
                  {sl}
                </option>
              ))}
            </select>
          </div>
          <input required={mode !== 'editor'} placeholder="Your full name" value={bkName} onChange={(e) => setBkName(e.target.value)} style={{ height: 40, padding: '0 12px', borderRadius: resolved.radius, border: `1px solid ${theme.muted}44` }} />
          <input required={mode !== 'editor'} type="email" placeholder="Your email" value={bkEmail} onChange={(e) => setBkEmail(e.target.value)} style={{ height: 40, padding: '0 12px', borderRadius: resolved.radius, border: `1px solid ${theme.muted}44` }} />
          <button type="submit" style={{ height: 40, borderRadius: resolved.btnRadius, border: 0, background: theme.primary, color: '#fff', cursor: 'pointer', fontSize: 14 }}>
            Confirm Appointment
          </button>
          {bookingDone && (
            <p style={{ fontSize: 13, color: theme.primary }}>
              {sandbox ? `Local preview: appointment simulated for ${bookingDate} at ${bookingSlot}.` : `Booking confirmed for ${bookingDate} at ${bookingSlot}.`}
            </p>
          )}
          {submitError && (
            <p role="alert" style={{ fontSize: 12, color: '#c4242a' }}>
              {submitError}
            </p>
          )}
        </form>
      </div>
    </div>
  );
}

export function MemberPortalRenderer({ props: p, resolved, ctx }: TypedBlockRenderProps<MemberPortalProps>) {
  const { theme, project, editable, sandbox, canPersist, memberSession, onMemberAuth } = ctx;
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [memName, setMemName] = useState('');
  const [memEmail, setMemEmail] = useState('');
  const [memPass, setMemPass] = useState('');
  const [authMsg, setAuthMsg] = useState('');

  return (
    <div className={resolved.surfaceClassName} style={{ maxWidth: theme.maxWidth, margin: '0 auto', ...resolved.domWrap }}>
      <div style={{ padding: 24, borderRadius: resolved.radius, border: `1px solid ${theme.muted}33`, background: theme.surface, maxWidth: 520 }}>
        <h3 style={{ margin: '0 0 6px', fontSize: 22 }}>{p.title}</h3>
        <p style={{ margin: '0 0 16px', fontSize: 14, opacity: 0.75 }}>{p.subtitle}</p>
        {memberSession ? (
          <div>
            <div style={{ padding: 14, borderRadius: resolved.radius, background: `${theme.primary}15`, marginBottom: 12, fontSize: 14 }}>
              <strong>
                Signed in as {memberSession.name} ({memberSession.tier.toUpperCase()})
              </strong>
              <p style={{ margin: '8px 0 0' }}>{p.protectedContent}</p>
            </div>
            <button type="button" onClick={() => onMemberAuth?.(null)} style={{ height: 36, padding: '0 14px', borderRadius: resolved.btnRadius, border: `1px solid ${theme.muted}44`, cursor: 'pointer', fontSize: 13 }}>
              Sign out
            </button>
          </div>
        ) : (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (editable || !project) return;
              const email = memEmail.trim().toLowerCase();
              const pass = memPass;
              if (!email || !pass) {
                setAuthMsg('Email and password are required.');
                return;
              }
              try {
                const list = await storage.listMembers(project.id);
                if (authMode === 'login') {
                  let matched: SiteMember | null = null;
                  for (const candidate of list) {
                    if (candidate.email.toLowerCase() !== email) continue;
                    const check = await verifyPassword(pass, candidate.passwordHash);
                    if (!check.ok) continue;
                    matched = candidate;
                    if (canPersist && (check.legacy || needsRehash(candidate.passwordHash))) {
                      try {
                        const upgraded: SiteMember = { ...candidate, passwordHash: await hashPassword(pass) };
                        const upgradeRes = await storage.saveMember(upgraded);
                        if (upgradeRes.ok) matched = upgraded;
                      } catch {
                        /* Keep verified session if rehash persistence fails. */
                      }
                    }
                    break;
                  }
                  if (matched) {
                    onMemberAuth?.(matched);
                    setAuthMsg('');
                  } else {
                    setAuthMsg('Invalid credentials. Switch to Create account to register.');
                  }
                } else {
                  if (pass.length < 6) {
                    setAuthMsg('Password must be at least 6 characters.');
                    return;
                  }
                  if (list.some((m) => m.email.toLowerCase() === email)) {
                    setAuthMsg('An account with this email already exists. Sign in instead.');
                    return;
                  }
                  const created: SiteMember = {
                    id: uid('mem'),
                    siteId: project.id,
                    name: memName || email.split('@')[0],
                    email,
                    passwordHash: await hashPassword(pass),
                    tier: 'free',
                    active: true,
                    createdAt: Date.now(),
                  };
                  if (canPersist) {
                    const createRes = await storage.saveMember(created);
                    if (!createRes.ok) {
                      setAuthMsg(createRes.error || 'Could not save member account.');
                      return;
                    }
                    await runWorkflowsForTrigger(project, 'member_signup', { name: created.name, email: created.email }, { sandbox });
                  }
                  onMemberAuth?.(created);
                  setAuthMsg('');
                }
              } catch {
                setAuthMsg('Member storage is unavailable in this browser.');
              }
            }}
            style={{ display: 'grid', gap: 10 }}
          >
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" onClick={() => setAuthMode('login')} style={{ padding: '4px 12px', borderRadius: 999, border: `1px solid ${authMode === 'login' ? theme.primary : `${theme.muted}33`}`, fontSize: 12 }}>
                Sign in
              </button>
              <button type="button" onClick={() => setAuthMode('signup')} style={{ padding: '4px 12px', borderRadius: 999, border: `1px solid ${authMode === 'signup' ? theme.primary : `${theme.muted}33`}`, fontSize: 12 }}>
                Create account
              </button>
            </div>
            {authMode === 'signup' && (
              <input required placeholder="Full Name" value={memName} onChange={(e) => setMemName(e.target.value)} style={{ height: 38, padding: '0 12px', borderRadius: resolved.radius, border: `1px solid ${theme.muted}44` }} />
            )}
            <input required type="email" placeholder="Email" value={memEmail} onChange={(e) => setMemEmail(e.target.value)} style={{ height: 38, padding: '0 12px', borderRadius: resolved.radius, border: `1px solid ${theme.muted}44` }} />
            <input required minLength={6} type="password" placeholder="Password" value={memPass} onChange={(e) => setMemPass(e.target.value)} style={{ height: 38, padding: '0 12px', borderRadius: resolved.radius, border: `1px solid ${theme.muted}44` }} />
            <button type="submit" style={{ height: 38, borderRadius: resolved.btnRadius, border: 0, background: theme.primary, color: '#fff', cursor: 'pointer', fontSize: 13 }}>
              {authMode === 'login' ? 'Sign in' : 'Register'}
            </button>
            <p style={{ fontSize: 11, opacity: 0.65, margin: 0 }}>Demo mode: local browser storage only (not production authentication).</p>
            {authMsg && <p style={{ fontSize: 12, color: '#c4242a', margin: 0 }}>{authMsg}</p>}
          </form>
        )}
      </div>
    </div>
  );
}
