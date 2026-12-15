import { NextRequest, NextResponse } from 'next/server'
import { contactFormSchema, getFieldErrors } from '@/lib/validation'
import { sanitize, sanitizeEmail } from '@/lib/sanitize'
import { escapeHtml } from '@/lib/markdown'
import { sendBrandedEmail } from '@/lib/email'
import { createClient } from '@/lib/supabase/admin'
import { isSameOrigin } from '@/lib/csrf'
import { checkRateLimit, clientIp } from '@/lib/rate-limiter'

const CONTACT_TO = process.env.CONTACT_TO_EMAIL || 'hello@techpivo.com'

// Topic routing: disputes and order problems go straight to the order desk;
// everything else to general support. The sender always gets an instant ack.
const TOPICS: Record<string, { label: string; event: string; inbox: string }> = {
  general: { label: 'General question', event: 'support_request', inbox: CONTACT_TO },
  order: { label: 'Order help', event: 'support_request', inbox: CONTACT_TO },
  support: { label: 'Technical support', event: 'support_request', inbox: CONTACT_TO },
  dispute: { label: 'Order dispute / complaint', event: 'dispute_opened', inbox: CONTACT_TO },
  partnership: { label: 'Partnership / press', event: 'support_request', inbox: CONTACT_TO },
}

export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  const limit = checkRateLimit(`contact_${clientIp(req)}`, { limit: 6, windowMs: 10 * 60 * 1000 })
  if (!limit.allowed) {
    return NextResponse.json({ error: 'Too many messages. Please try again in a few minutes.' }, { status: 429 })
  }

  try {
    const raw = await req.json()
    const topicKey = String((raw as { topic?: unknown })?.topic || 'general').slice(0, 24)
    const topic = TOPICS[topicKey] || TOPICS.general
    const validationResult = contactFormSchema.safeParse(raw)

    if (!validationResult.success) {
      const errors = getFieldErrors(validationResult.error)
      return NextResponse.json(
        { success: false, error: 'Validation failed', errors },
        { status: 400 }
      )
    }

    const formData = {
      name: sanitize(validationResult.data.name),
      email: sanitizeEmail(validationResult.data.email),
      subject: sanitize(validationResult.data.subject || ''),
      message: sanitize(validationResult.data.message),
    }

    const safeName = escapeHtml(formData.name)
    const safeEmail = escapeHtml(formData.email)
    const safeSubject = escapeHtml(formData.subject)
    const safeMessage = escapeHtml(formData.message)

    const htmlBody = `<p><strong>Topic:</strong> ${escapeHtml(topic.label)}</p>
<p><strong>Name:</strong> ${safeName}</p>
<p><strong>Email:</strong> ${safeEmail}</p>
<p><strong>Subject:</strong> ${safeSubject || 'N/A'}</p>
<p><strong>Message:</strong></p>
<p style="margin:0;">${safeMessage}</p>`

    // 1. Team notification (support / dispute template family).
    const result = await sendBrandedEmail({
      to: topic.inbox,
      subject: `${topic.event === 'dispute_opened' ? 'Dispute' : 'Support'}: ${formData.subject || formData.name}`,
      title: topic.event === 'dispute_opened'
        ? `Dispute opened by ${formData.name}`
        : `New support request from ${formData.name}`,
      badge: topic.label,
      bodyHtml: htmlBody,
      replyTo: formData.email,
      eventType: topic.event,
      vars: {
        name: formData.name,
        title: topic.event === 'dispute_opened' ? `Dispute opened by ${formData.name}` : `New support request from ${formData.name}`,
        content: htmlBody,
        preheader: `${topic.label} from ${formData.name}`,
      },
    })

    if (!result.ok) {
      console.error('Resend error:', result.error)
    }

    // 2. Instant acknowledgement to the sender so they know it reached us.
    void sendBrandedEmail({
      to: formData.email,
      subject: 'We received your message — TechPivo Market',
      title: 'Thanks for reaching out!',
      badge: 'Support',
      preheader: 'Your message landed with our support team.',
      bodyHtml: `<p>Hi${formData.name ? ` ${safeName}` : ''}, thanks for contacting TechPivo Market.</p>
<p>Your message (<strong>${safeSubject || topic.label}</strong>) is with our team and a human will reply within 24 hours on business days.</p>
<p style="color:#64748B;font-size:13px;">Need to add more detail? Just reply to this email.</p>`,
      eventType: 'support_reply',
      cta: { label: 'Visit the Help Center', url: `${(process.env.NEXT_PUBLIC_SITE_URL || 'https://techpivo.com').replace(/\/$/, '')}/marketplace/help` },
    }).catch(() => {})

    try {
      const db = createClient()
      await db.from('contact_messages').insert({
        name: formData.name,
        email: formData.email,
        subject: `[${topic.label}] ${formData.subject}`.slice(0, 200),
        message: formData.message,
      })
    } catch (dbErr) {
      console.error('Failed to save contact message to DB:', dbErr)
    }

    return NextResponse.json({ success: true, message: 'Message sent successfully' })
  } catch (e) {
    console.error('Contact API error:', e)
    return NextResponse.json({ error: 'Failed to submit enquiry. Please try again.' }, { status: 500 })
  }
}

export async function OPTIONS(req: NextRequest) {
  const origin = req.headers.get('origin') || ''
  const allowed = isSameOrigin(req) ? origin : 'https://techpivo.com'

  return new NextResponse(null, {
    status: 200,
    headers: {
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Allow-Origin': allowed || 'https://techpivo.com',
      'Access-Control-Max-Age': '86400',
    },
  })
}
