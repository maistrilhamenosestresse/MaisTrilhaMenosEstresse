'use client'

import { useEffect, useRef, useState } from 'react'

const WIDTH = 1152
const HEIGHT = 424
const TOTAL_SCENES = 15
type Keys = { left: boolean; right: boolean; jump: boolean }

export default function TrailGame() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const keys = useRef<Keys>({ left: false, right: false, jump: false })
  const sceneRef = useRef(1)
  const [scene, setScene] = useState(1)
  const [started, setStarted] = useState(false)

  useEffect(() => {
    const canvas = canvasRef.current
    const context = canvas?.getContext('2d')
    if (!canvas || !context) return
    const background = new Image()
    const playerImage = new Image()
    const player = { x: 145, y: 318, velocityY: 0, grounded: true }
    let frame = 0
    let running = true
    let last = performance.now()
    const loadScene = (number: number) => { background.src = `/game2d/backgrounds/scene-${String(number).padStart(2, '0')}.png` }
    playerImage.src = '/game2d/characters/nivea.png'
    loadScene(1)

    const draw = (now: number) => {
      if (!running) return
      const delta = Math.min((now - last) / 1000, 0.04)
      last = now
      const direction = Number(keys.current.right) - Number(keys.current.left)
      player.x = Math.max(42, Math.min(WIDTH - 74, player.x + direction * 240 * delta))
      if (keys.current.jump && player.grounded) { player.velocityY = -455; player.grounded = false }
      player.velocityY += 1150 * delta
      player.y += player.velocityY * delta
      if (player.y >= 318) { player.y = 318; player.velocityY = 0; player.grounded = true }
      if (player.x > WIDTH - 80 && sceneRef.current < TOTAL_SCENES) {
        player.x = 42
        sceneRef.current += 1
        setScene(sceneRef.current)
        loadScene(sceneRef.current)
      }
      context.clearRect(0, 0, WIDTH, HEIGHT)
      if (background.complete && background.naturalWidth) context.drawImage(background, 0, 0, WIDTH, HEIGHT)
      else { context.fillStyle = '#102b32'; context.fillRect(0, 0, WIDTH, HEIGHT) }
      const shade = context.createLinearGradient(0, 0, 0, HEIGHT)
      shade.addColorStop(0, 'rgba(5, 18, 27, .08)'); shade.addColorStop(.62, 'rgba(5, 18, 27, .18)'); shade.addColorStop(1, 'rgba(2, 12, 19, .78)')
      context.fillStyle = shade; context.fillRect(0, 0, WIDTH, HEIGHT)
      context.fillStyle = 'rgba(0,0,0,.36)'; context.beginPath(); context.ellipse(player.x, 386, 32, 7, 0, 0, Math.PI * 2); context.fill()
      if (playerImage.complete && playerImage.naturalWidth) context.drawImage(playerImage, 0, 0, playerImage.naturalWidth / 4, playerImage.naturalHeight, player.x - 34, player.y - 155, 68, 155)
      context.fillStyle = '#ff7433'; context.fillRect(player.x - 4, player.y - 6, 8, 8)
      frame = requestAnimationFrame(draw)
    }
    const onKey = (event: KeyboardEvent, value: boolean) => {
      const key = event.key.toLowerCase()
      if (['arrowleft', 'arrowright', 'arrowup', ' ', 'a', 'd', 'w'].includes(key)) event.preventDefault()
      if (key === 'arrowleft' || key === 'a') keys.current.left = value
      if (key === 'arrowright' || key === 'd') keys.current.right = value
      if (key === 'arrowup' || key === 'w' || key === ' ') keys.current.jump = value
    }
    const down = (event: KeyboardEvent) => onKey(event, true)
    const up = (event: KeyboardEvent) => onKey(event, false)
    window.addEventListener('keydown', down); window.addEventListener('keyup', up)
    frame = requestAnimationFrame(draw)
    return () => { running = false; cancelAnimationFrame(frame); window.removeEventListener('keydown', down); window.removeEventListener('keyup', up) }
  }, [])

  const hold = (name: keyof Keys, value: boolean) => (event: React.PointerEvent<HTMLButtonElement>) => { event.preventDefault(); keys.current[name] = value }
  return <section className="trail-game-shell" aria-label="Jogo Mais Trilha">
    <div className="trail-game-topline"><span>MAIS TRILHA</span><span>CENA {String(scene).padStart(2, '0')} / {TOTAL_SCENES}</span></div>
    <div className="trail-game-stage">
      <canvas ref={canvasRef} width={WIDTH} height={HEIGHT} aria-label="Floresta corrompida, jogo lateral" />
      {!started && <div className="trail-game-start"><p>A floresta mudou.<br /><strong>Encontre o caminho de volta.</strong></p><button type="button" onClick={() => setStarted(true)}>Começar aventura</button></div>}
      <div className={`trail-game-controls${started ? ' is-visible' : ''}`}>
        <button type="button" aria-label="Mover para esquerda" onPointerDown={hold('left', true)} onPointerUp={hold('left', false)} onPointerLeave={hold('left', false)}>←</button>
        <button type="button" aria-label="Mover para direita" onPointerDown={hold('right', true)} onPointerUp={hold('right', false)} onPointerLeave={hold('right', false)}>→</button>
        <button type="button" aria-label="Pular" onPointerDown={hold('jump', true)} onPointerUp={hold('jump', false)} onPointerLeave={hold('jump', false)}>↑</button>
      </div>
    </div>
    <p className="trail-game-help">A/D ou ←/→ para caminhar · Espaço ou ↑ para pular · No celular, use os botões</p>
  </section>
}
