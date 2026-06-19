/**
 * CDN URL helpers — serves question media and result PDFs via CloudFront
 * Per docs Section 13 and 17.2
 */

const CLOUDFRONT = process.env.NEXT_PUBLIC_CLOUDFRONT_URL?.replace(/\/$/, '')
const BUCKET     = process.env.AWS_S3_BUCKET ?? 'cbt-bucket'
const REGION     = process.env.AWS_REGION ?? 'us-east-1'

/**
 * Get a CDN URL for publicly accessible assets (question media, certificates).
 * Falls back to direct S3 URL if CloudFront is not configured.
 */
export function getCDNUrl(s3Key: string): string {
  if (CLOUDFRONT) return `${CLOUDFRONT}/${s3Key}`
  return `https://${BUCKET}.s3.${REGION}.amazonaws.com/${s3Key}`
}

/**
 * Determine whether to use CDN or pre-signed URL based on object type.
 * Public objects (question media, certs) → CDN.
 * Private objects (proctor snapshots, answer scripts) → pre-signed URL.
 */
export function isPublicS3Key(key: string): boolean {
  const publicPrefixes = [
    'orgs/',  // question-media and certificates are public within this prefix
  ]
  const privateSubPaths = [
    '/proctor-snapshots/',
    '/answer-scripts/',
    '/result-exports/',
    '/imports/',
  ]

  if (!publicPrefixes.some((p) => key.startsWith(p))) return false
  return !privateSubPaths.some((p) => key.includes(p))
}
