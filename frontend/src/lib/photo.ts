import { supabase } from './supabase'

/**
 * Shrink the photo in the browser, then upload it to Supabase Storage.
 * Redrawing it also removes hidden details such as the GPS location.
 */
export async function uploadPhoto(file: File, userId: string): Promise<string> {
  let image: ImageBitmap
  try {
    image = await createImageBitmap(file)
  } catch {
    throw new Error('This photo cannot be opened. Choose a JPG or PNG photo.')
  }
  const scale = Math.min(1, 1200 / Math.max(image.width, image.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(image.width * scale))
  canvas.height = Math.max(1, Math.round(image.height * scale))
  const context = canvas.getContext('2d')!
  context.fillStyle = '#fff'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.drawImage(image, 0, 0, canvas.width, canvas.height)
  image.close()
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.82))
  if (!blob) throw new Error('This photo cannot be used. Choose another one.')

  const path = `${userId}/${crypto.randomUUID()}.jpg`
  const bucket = supabase.storage.from('food-photos')
  const { error } = await bucket.upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' })
  if (error) throw new Error('The photo did not upload. Check your internet connection and try again.')
  return bucket.getPublicUrl(path).data.publicUrl
}
