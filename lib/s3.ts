import { S3Client, PutObjectCommand, GetObjectCommand } from '@aws-sdk/client-s3'
import { getSignedUrl as awsGetSignedUrl } from '@aws-sdk/s3-request-presigner'

const s3 = new S3Client({
  region: process.env.AWS_REGION ?? 'us-east-1',
  credentials: {
    accessKeyId:     process.env.AWS_ACCESS_KEY_ID ?? '',
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY ?? '',
  },
})

const BUCKET        = process.env.AWS_S3_BUCKET ?? 'cbt-bucket'
const CLOUDFRONT_URL = process.env.NEXT_PUBLIC_CLOUDFRONT_URL

// ─── Upload buffer to S3 ──────────────────────────────────────────────────────
export async function uploadToS3(
  key: string,
  body: Buffer | string,
  contentType: string
): Promise<string> {
  await s3.send(
    new PutObjectCommand({ Bucket: BUCKET, Key: key, Body: body, ContentType: contentType })
  )
  return key
}

// ─── Pre-signed download URL (private objects) ────────────────────────────────
export async function getSignedUrl(
  key: string,
  expiresInSeconds = 900 // 15 minutes
): Promise<string> {
  return awsGetSignedUrl(
    s3,
    new GetObjectCommand({ Bucket: BUCKET, Key: key }),
    { expiresIn: expiresInSeconds }
  )
}

// ─── Pre-signed upload URL (for client-direct uploads) ───────────────────────
export async function getUploadSignedUrl(
  key: string,
  contentType: string,
  expiresInSeconds = 300
): Promise<string> {
  return awsGetSignedUrl(
    s3,
    new PutObjectCommand({ Bucket: BUCKET, Key: key, ContentType: contentType }),
    { expiresIn: expiresInSeconds }
  )
}

// ─── CDN URL helper ───────────────────────────────────────────────────────────
// Public objects (question media, certificates) served via CloudFront
export function getCDNUrl(key: string): string {
  if (CLOUDFRONT_URL) return `${CLOUDFRONT_URL}/${key}`
  return `https://${BUCKET}.s3.${process.env.AWS_REGION ?? 'us-east-1'}.amazonaws.com/${key}`
}

// ─── S3 key builders ──────────────────────────────────────────────────────────
export const S3_KEYS = {
  questionMedia:   (orgId: string, filename: string) =>
                   `orgs/${orgId}/question-media/${filename}`,
  proctorSnapshot: (orgId: string, sessionId: string, timestamp: number) =>
                   `orgs/${orgId}/proctor-snapshots/${sessionId}/${timestamp}.jpg`,
  resultExport:    (orgId: string, resultId: string) =>
                   `orgs/${orgId}/result-exports/${resultId}.pdf`,
  certificate:     (orgId: string, resultId: string) =>
                   `orgs/${orgId}/certificates/${resultId}.pdf`,
  answerScript:    (orgId: string, sessionId: string) =>
                   `orgs/${orgId}/answer-scripts/${sessionId}.pdf`,
  bulkImport:      (orgId: string, filename: string) =>
                   `orgs/${orgId}/imports/${filename}`,
}