import { useEffect, useState } from 'react'

// Slideshow de fotos do artista atras da capa: preenche todo o grid,
// fotos com zoom lento (Ken Burns) e fade entre elas.
export default function ArtistSlideshow({ photos }) {
  const [index, setIndex] = useState(0)
  const [hidden, setHidden] = useState(new Set())

  useEffect(() => {
    setIndex(0)
    setHidden(new Set())
  }, [photos])

  useEffect(() => {
    if (photos.length <= 1) return undefined
    const id = setInterval(() => setIndex(i => (i + 1) % photos.length), 6000)
    return () => clearInterval(id)
  }, [photos.length])

  if (!photos.length) return null

  return (
    <div className="artist-slideshow" aria-hidden="true">
      {photos.map((src, i) => hidden.has(i) ? null : (
        <img
          key={src}
          src={src}
          alt=""
          className={`artist-slide${i === index ? ' active' : ''}`}
          onError={() => setHidden(prev => new Set(prev).add(i))}
        />
      ))}
      <div className="artist-slideshow-shade" />
    </div>
  )
}
