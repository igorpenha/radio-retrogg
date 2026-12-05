function toHex({ r, g, b }) {
  return `#${[r, g, b].map(channel => Math.round(channel).toString(16).padStart(2, '0')).join('')}`
}

const VIBRANT_FALLBACKS = ['#00f0ff', '#ff2a85', '#8a2be2']

function colorSaturation({ r, g, b }) {
  const max = Math.max(r, g, b)
  return max === 0 ? 0 : (max - Math.min(r, g, b)) / max
}

function colorDistance(left, right) {
  return Math.hypot(left.r - right.r, left.g - right.g, left.b - right.b)
}

function colorHue({ r, g, b }) {
  const red = r / 255
  const green = g / 255
  const blue = b / 255
  const max = Math.max(red, green, blue)
  const min = Math.min(red, green, blue)
  const delta = max - min
  if (!delta) return 0

  let hue
  if (max === red) hue = 60 * (((green - blue) / delta) % 6)
  else if (max === green) hue = 60 * ((blue - red) / delta + 2)
  else hue = 60 * ((red - green) / delta + 4)
  return hue < 0 ? hue + 360 : hue
}

function enhanceColor(color) {
  const r = color.r / 255
  const g = color.g / 255
  const b = color.b / 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const delta = max - min
  const lightness = (max + min) / 2
  const hue = colorHue(color)

  const saturation = delta
    ? delta / (1 - Math.abs(2 * lightness - 1))
    : 0
  const vividSaturation = Math.max(0.56, saturation)
  const vividLightness = Math.min(0.72, Math.max(0.4, lightness))
  const chroma = (1 - Math.abs(2 * vividLightness - 1)) * vividSaturation
  const secondary = chroma * (1 - Math.abs((hue / 60) % 2 - 1))
  const match = vividLightness - chroma / 2
  let channels

  if (hue < 60) channels = [chroma, secondary, 0]
  else if (hue < 120) channels = [secondary, chroma, 0]
  else if (hue < 180) channels = [0, chroma, secondary]
  else if (hue < 240) channels = [0, secondary, chroma]
  else if (hue < 300) channels = [secondary, 0, chroma]
  else channels = [chroma, 0, secondary]

  return {
    r: (channels[0] + match) * 255,
    g: (channels[1] + match) * 255,
    b: (channels[2] + match) * 255,
  }
}

function fromHex(hex) {
  return {
    r: Number.parseInt(hex.slice(1, 3), 16),
    g: Number.parseInt(hex.slice(3, 5), 16),
    b: Number.parseInt(hex.slice(5, 7), 16),
  }
}

export async function extractAlbumPalette(url) {
  const image = new Image()
  image.crossOrigin = 'anonymous'

  await new Promise((resolve, reject) => {
    image.onload = resolve
    image.onerror = () => reject(new Error(`Unable to load album cover: ${url}`))
    image.src = url
  })

  const canvas = document.createElement('canvas')
  canvas.width = 32
  canvas.height = 32
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) throw new Error('Unable to create a canvas context for album colors')

  context.drawImage(image, 0, 0, canvas.width, canvas.height)
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data
  const colors = new Map()

  for (let i = 0; i < pixels.length; i += 16) {
    const r = pixels[i]
    const g = pixels[i + 1]
    const b = pixels[i + 2]
    const alpha = pixels[i + 3]
    if (alpha < 128) continue

    const key = `${r >> 4}:${g >> 4}:${b >> 4}`
    const brightness = (r + g + b) / 3
    const saturation = colorSaturation({ r, g, b })
    const safeBrightness = brightness > 24 && brightness < 240
    if (!safeBrightness || saturation <= 0.22) continue

    const sample = colors.get(key) || { count: 0, r: 0, g: 0, b: 0 }
    sample.count += 1
    sample.r += r
    sample.g += g
    sample.b += b
    colors.set(key, sample)
  }

  const rankColors = histogram => [...histogram.values()]
    .map(sample => {
      const color = {
        r: sample.r / sample.count,
        g: sample.g / sample.count,
        b: sample.b / sample.count,
      }
      return {
        color,
        score: sample.count * (0.65 + colorSaturation(color)),
      }
    })
    .sort((a, b) => b.score - a.score)
    .map(({ color }) => color)

  const candidates = [
    ...rankColors(colors),
    ...VIBRANT_FALLBACKS.map(fromHex),
  ]
  const palette = []
  for (const color of candidates) {
    const enhanced = enhanceColor(color)
    const hue = colorHue(color)
    const saturation = colorSaturation(color)
    const isDistinct = palette.every(existing => {
      const difference = Math.abs(existing.hue - hue)
      const hueDistance = Math.min(difference, 360 - difference)
      const hasDistinctHue = existing.saturation < 0.22 || saturation < 0.22 || hueDistance > 32
      return colorDistance(existing.color, enhanced) > 48 && hasDistinctHue
    })
    if (isDistinct) {
      palette.push({ color: enhanced, hue, saturation })
      if (palette.length === 3) break
    }
  }

  if (palette.length < 3) throw new Error('Unable to find three distinct album colors')

  const [accent, secondary, tertiary] = palette.map(entry => entry.color)

  return {
    accent: toHex(accent),
    secondary: toHex(secondary),
    tertiary: toHex(tertiary),
  }
}
