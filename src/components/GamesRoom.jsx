import { useState, useEffect, useMemo } from 'react'
import { X, Gamepad2 } from 'lucide-react'

// ---------------- Jogo da Velha ----------------
const LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
]

function velhaWinner(board) {
  for (const [a, b, c] of LINES) {
    if (board[a] && board[a] === board[b] && board[a] === board[c]) return board[a]
  }
  return null
}

function TicTacToe() {
  const [board, setBoard] = useState(Array(9).fill(null))
  const [xIsNext, setXIsNext] = useState(true)
  const [score, setScore] = useState({ X: 0, O: 0, E: 0 })
  const winner = velhaWinner(board)
  const draw = !winner && board.every(Boolean)

  useEffect(() => {
    if (xIsNext || winner || draw) return
    const t = setTimeout(() => {
      const empty = board.map((v, i) => (v ? null : i)).filter(v => v !== null)
      if (!empty.length) return
      // Tenta ganhar, depois bloquear, depois centro, depois aleatorio.
      const pick = (mark) => {
        for (const [a, b, c] of LINES) {
          const line = [board[a], board[b], board[c]]
          if (line.filter(v => v === mark).length === 2 && line.includes(null)) {
            return [a, b, c][line.indexOf(null)]
          }
        }
        return null
      }
      const move = pick('O') ?? pick('X') ?? (board[4] === null ? 4 : null) ?? empty[Math.floor(Math.random() * empty.length)]
      const next = board.slice()
      next[move] = 'O'
      setBoard(next)
      setXIsNext(true)
    }, 450)
    return () => clearTimeout(t)
  }, [board, xIsNext, winner, draw])

  const play = (i) => {
    if (board[i] || winner || draw) return
    if (!xIsNext) return
    const next = board.slice()
    next[i] = xIsNext ? 'X' : 'O'
    setBoard(next)
    setXIsNext(!xIsNext)
  }

  const reset = (clearScore = false) => {
    setBoard(Array(9).fill(null))
    setXIsNext(true)
    if (clearScore) setScore({ X: 0, O: 0, E: 0 })
  }

  useEffect(() => {
    if (winner) setScore(s => ({ ...s, [winner]: s[winner] + 1 }))
    else if (draw) setScore(s => ({ ...s, E: s.E + 1 }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [winner, draw])

  return (
    <div>
      <div className="games-board-velha">
        {board.map((cell, i) => (
          <button key={i} className={`games-cell ${cell === 'X' ? 'mark-x' : cell === 'O' ? 'mark-o' : ''}`} onClick={() => play(i)} aria-label={`Casa ${i + 1}`}>
            {cell}
          </button>
        ))}
      </div>
      <p className="games-status">
        {winner ? `Vencedor: ${winner === 'X' ? 'Voce (X)' : 'Maquina (O)'}` : draw ? 'Empate!' : xIsNext ? 'Sua vez (X)' : 'Vez da maquina (O)'}
      </p>
      <p className="games-score">Placar — X: {score.X} · O: {score.O} · Empates: {score.E}</p>
      <button className="games-btn" onClick={() => reset()}>Nova partida</button>
    </div>
  )
}

// ---------------- Jogo da Dama (simplificado) ----------------
const DIRS_KING = [[-1, -1], [-1, 1], [1, -1], [1, 1]]
const inBounds = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8

function initialBoard() {
  const b = Array.from({ length: 8 }, () => Array(8).fill(null))
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if ((r + c) % 2 !== 1) continue
      if (r < 3) b[r][c] = { player: 2, king: false }
      if (r > 4) b[r][c] = { player: 1, king: false }
    }
  }
  return b
}

function pieceMoves(board, r, c) {
  const piece = board[r][c]
  if (!piece) return { moves: [], captures: [] }
  const dirs = piece.king ? DIRS_KING : piece.player === 1 ? [[-1, -1], [-1, 1]] : [[1, -1], [1, 1]]
  const moves = []
  const captures = []
  for (const [dr, dc] of dirs) {
    const nr = r + dr
    const nc = c + dc
    if (inBounds(nr, nc) && !board[nr][nc]) moves.push({ r: nr, c: nc })
    const jr = r + dr * 2
    const jc = c + dc * 2
    if (inBounds(jr, jc) && inBounds(nr, nc) && board[nr][nc] && board[nr][nc].player !== piece.player && !board[jr][jc]) {
      captures.push({ r: jr, c: jc, captured: { r: nr, c: nc } })
    }
  }
  return { moves, captures }
}

function Checkers() {
  const [board, setBoard] = useState(initialBoard)
  const [turn, setTurn] = useState(1)
  const [selected, setSelected] = useState(null)
  const [mustContinue, setMustContinue] = useState(null)
  const [winner, setWinner] = useState(null)

  const counts = useMemo(() => {
    let p1 = 0
    let p2 = 0
    board.forEach(row => row.forEach(p => { if (p?.player === 1) p1++; if (p?.player === 2) p2++ }))
    return { p1, p2 }
  }, [board])

  const anyCapture = (b, player) => {
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        if (b[r][c]?.player === player && pieceMoves(b, r, c).captures.length) return true
      }
    }
    return false
  }

  const hasAnyMove = (b, player) => {
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        if (b[r][c]?.player === player) {
          const { moves, captures } = pieceMoves(b, r, c)
          if (moves.length || captures.length) return true
        }
      }
    }
    return false
  }

  const targets = useMemo(() => {
    if (!selected) return []
    const { moves, captures } = pieceMoves(board, selected.r, selected.c)
    const forced = anyCapture(board, turn)
    return forced ? captures : [...moves, ...captures]
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [board, selected, turn])

  const doMove = (to) => {
    if (!selected) return
    const next = board.map(row => row.map(p => (p ? { ...p } : null)))
    const piece = next[selected.r][selected.c]
    next[selected.r][selected.c] = null
    if (to.captured) next[to.captured.r][to.captured.c] = null
    if ((piece.player === 1 && to.r === 0) || (piece.player === 2 && to.r === 7)) piece.king = true
    next[to.r][to.c] = piece

    const other = turn === 1 ? 2 : 1
    const otherCount = next.flat().filter(p => p?.player === other).length
    if (otherCount === 0) { setBoard(next); setWinner(turn); setSelected(null); setMustContinue(null); return }

    if (to.captured) {
      const again = pieceMoves(next, to.r, to.c).captures
      if (again.length) {
        setBoard(next)
        setSelected({ r: to.r, c: to.c })
        setMustContinue({ r: to.r, c: to.c })
        return
      }
    }
    setBoard(next)
    setSelected(null)
    setMustContinue(null)
    if (!hasAnyMove(next, other)) { setWinner(turn); return }
    setTurn(other)
  }

  const clickSquare = (r, c) => {
    if (winner) return
    const piece = board[r][c]
    if (selected) {
      const target = targets.find(t => t.r === r && t.c === c)
      if (target) { doMove(target); return }
    }
    if (turn !== 1) return
    if (piece?.player === turn && (!mustContinue || (mustContinue.r === r && mustContinue.c === c))) {
      setSelected(selected?.r === r && selected?.c === c ? null : { r, c })
    } else {
      setSelected(null)
    }
  }

  const reset = () => {
    setBoard(initialBoard())
    setTurn(1)
    setSelected(null)
    setMustContinue(null)
    setWinner(null)
  }

  // Maquina (jogador 2, rosa): captura quando pode, senao joga aleatorio.
  useEffect(() => {
    if (turn !== 2 || winner) return
    const t = setTimeout(() => {
      setBoard(prev => {
        let b = prev.map(row => row.map(p => (p ? { ...p } : null)))
        let current = { r: -1, c: -1 }
        // Escolhe uma peca da maquina com captura; senao, qualquer jogada.
        const options = []
        for (let r = 0; r < 8; r++) {
          for (let c = 0; c < 8; c++) {
            if (b[r][c]?.player !== 2) continue
            const { moves, captures } = pieceMoves(b, r, c)
            captures.forEach(m => options.push({ from: { r, c }, to: m, capture: true }))
            moves.forEach(m => options.push({ from: { r, c }, to: m, capture: false }))
          }
        }
        if (!options.length) { setWinner(1); return prev }
        const captures = options.filter(o => o.capture)
        let pick = (captures.length ? captures : options)[Math.floor(Math.random() * (captures.length ? captures.length : options.length))]
        // Aplica a jogada e encadeia capturas da mesma peca.
        for (;;) {
          const piece = b[pick.from.r][pick.from.c]
          b[pick.from.r][pick.from.c] = null
          if (pick.to.captured) b[pick.to.captured.r][pick.to.captured.c] = null
          if (pick.to.r === 7) piece.king = true
          b[pick.to.r][pick.to.c] = piece
          current = { r: pick.to.r, c: pick.to.c }
          if (!pick.to.captured) break
          const again = pieceMoves(b, current.r, current.c).captures
          if (!again.length) break
          pick = { from: current, to: again[Math.floor(Math.random() * again.length)], capture: true }
        }
        const p1Count = b.flat().filter(p => p?.player === 1).length
        if (p1Count === 0) { setWinner(2); return b }
        if (!hasAnyMove(b, 1)) { setWinner(2); return b }
        setTurn(1)
        return b
      })
    }, 650)
    return () => clearTimeout(t)
  }, [turn, winner])

  return (
    <div>
      <p className="games-status">
        {winner ? (winner === 1 ? 'Voce venceu!' : 'A maquina venceu!') : turn === 1 ? 'Sua vez (verde, embaixo)' : 'Vez da maquina (rosa, em cima)'}
        {mustContinue ? ' — capture de novo com a mesma peca!' : ''}
      </p>
      <p className="games-score">Pecas — Jogador 1: {counts.p1} · Jogador 2: {counts.p2}</p>
      <div className="games-board-dama">
        {board.map((row, r) => row.map((piece, c) => {
          const dark = (r + c) % 2 === 1
          const isTarget = targets.some(t => t.r === r && t.c === c)
          const isSelected = selected?.r === r && selected?.c === c
          return (
            <button
              key={`${r}-${c}`}
              className={`games-square ${dark ? 'dark' : 'light'} ${isSelected ? 'selected' : ''} ${isTarget ? 'target' : ''}`}
              onClick={() => clickSquare(r, c)}
              aria-label={`Casa ${r + 1}-${c + 1}`}
            >
              {piece && (
                <span className={`games-piece p${piece.player} ${piece.king ? 'king' : ''}`}>
                  {piece.king ? '★' : ''}
                </span>
              )}
            </button>
          )
        }))}
      </div>
      <p className="games-hint">Dama simplificada: anda 1 casa na diagonal, captura pulando a peca adversaria. Captura obrigatoria quando existir. Chegou no fim, vira dama (★).</p>
      <button className="games-btn" onClick={reset}>Nova partida</button>
    </div>
  )
}

// ---------------- Sala ----------------
export default function GamesRoom({ open, onClose }) {
  const [tab, setTab] = useState('velha')
  if (!open) return null
  return (
    <div className="games-overlay" role="dialog" aria-modal="true" aria-label="Sala de jogos">
      <div className="games-modal">
        <div className="games-header">
          <h2><Gamepad2 size={18} /> SALA DE JOGOS</h2>
          <button className="games-close" onClick={onClose} aria-label="Fechar sala de jogos"><X size={18} /></button>
        </div>
        <div className="games-tabs">
          <button className={tab === 'velha' ? 'games-tab active' : 'games-tab'} onClick={() => setTab('velha')}>Jogo da Velha</button>
          <button className={tab === 'dama' ? 'games-tab active' : 'games-tab'} onClick={() => setTab('dama')}>Jogo da Dama</button>
        </div>
        <div className="games-body">
          {tab === 'velha' && <TicTacToe />}
          {tab === 'dama' && <Checkers />}
        </div>
      </div>
    </div>
  )
}
