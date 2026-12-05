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
      // Minimax: a maquina nao perde. Ganha quando pode, bloqueia e cria garfos.
      const minimax = (b, isMax, depth) => {
        const w = velhaWinner(b)
        if (w === 'O') return 10 - depth
        if (w === 'X') return depth - 10
        if (b.every(Boolean)) return 0
        let best = isMax ? -Infinity : Infinity
        for (let i = 0; i < 9; i++) {
          if (b[i]) continue
          b[i] = isMax ? 'O' : 'X'
          const score = minimax(b, !isMax, depth + 1)
          b[i] = null
          best = isMax ? Math.max(best, score) : Math.min(best, score)
        }
        return best
      }
      let move = empty[0]
      let bestScore = -Infinity
      for (const i of empty) {
        board[i] = 'O'
        const score = minimax(board, false, 0)
        board[i] = null
        if (score > bestScore) { bestScore = score; move = i }
      }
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
  const moves = []
  const captures = []
  if (piece.king) {
    // Dama voadora: desliza o tabuleiro inteiro na diagonal.
    for (const [dr, dc] of DIRS_KING) {
      let step = 1
      while (inBounds(r + dr * step, c + dc * step) && !board[r + dr * step][c + dc * step]) {
        moves.push({ r: r + dr * step, c: c + dc * step })
        step++
      }
      // Captura de longe: primeira peca adversaria na diagonal, pouso em
      // qualquer casa vazia depois dela.
      const er = r + dr * step
      const ec = c + dc * step
      if (inBounds(er, ec) && board[er][ec] && board[er][ec].player !== piece.player) {
        let land = step + 1
        while (inBounds(r + dr * land, c + dc * land) && !board[r + dr * land][c + dc * land]) {
          captures.push({ r: r + dr * land, c: c + dc * land, captured: { r: er, c: ec } })
          land++
        }
      }
    }
  } else {
    // Peca comum: anda so para frente, mas captura para frente E para tras.
    const moveDirs = piece.player === 1 ? [[-1, -1], [-1, 1]] : [[1, -1], [1, 1]]
    for (const [dr, dc] of moveDirs) {
      const nr = r + dr
      const nc = c + dc
      if (inBounds(nr, nc) && !board[nr][nc]) moves.push({ r: nr, c: nc })
    }
    for (const [dr, dc] of DIRS_KING) {
      const nr = r + dr
      const nc = c + dc
      const jr = r + dr * 2
      const jc = c + dc * 2
      if (inBounds(jr, jc) && inBounds(nr, nc) && board[nr][nc] && board[nr][nc].player !== piece.player && !board[jr][jc]) {
        captures.push({ r: jr, c: jc, captured: { r: nr, c: nc } })
      }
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

  // Maquina (jogador 2, rosa): busca com minimax + poda alfa-beta.
  // Antes ela so olhava 1 lance e o calculo de "peca exposta" estava
  // invertido, por isso ela andava para dentro das suas capturas.
  // Agora ela simula 3 lances a frente (voce -> ela -> voce) e so
  // escolhe uma jogada se, depois da sua resposta, ela continua bem.
  const evaluate = (b) => {
    let score = 0
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const piece = b[r][c]
        if (!piece) continue
        const value = piece.king ? 300 : 100
        const advance = piece.player === 2 ? r : 7 - r
        const center = 1.5 - (Math.abs(3.5 - c) + Math.abs(3.5 - r)) / 7
        const homeRow = (piece.player === 2 && r === 0) || (piece.player === 1 && r === 7) ? 4 : 0
        const s = value + advance * 5 + center * 2 + homeRow
        score += piece.player === 2 ? s : -s
      }
    }
    return score
  }

  const applyMoveTo = (b, from, to) => {
    const next = b.map(row => row.map(p => (p ? { ...p } : null)))
    const piece = next[from.r][from.c]
    next[from.r][from.c] = null
    if (to.captured) next[to.captured.r][to.captured.c] = null
    if ((piece.player === 1 && to.r === 0) || (piece.player === 2 && to.r === 7)) piece.king = true
    next[to.r][to.c] = piece
    return next
  }

  // Todos os tabuleiros possiveis depois de um turno completo de `player`
  // (inclui as ramificacoes de capturas em cadeia da mesma peca).
  const generateTurns = (b, player) => {
    const results = []
    const expand = (board, pos) => {
      const positions = pos ? [pos] : (() => { const all = []; for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) if (board[r][c]?.player === player) all.push({ r, c }); return all })()
      const options = []
      for (const p of positions) {
        const { moves, captures } = pieceMoves(board, p.r, p.c)
        captures.forEach(m => options.push({ from: p, to: m, capture: true }))
        if (!pos) moves.forEach(m => options.push({ from: p, to: m, capture: false }))
      }
      const forced = options.filter(o => o.capture)
      const pool = forced.length ? forced : options
      for (const opt of pool) {
        const nb = applyMoveTo(board, opt.from, opt.to)
        if (opt.capture && pieceMoves(nb, opt.to.r, opt.to.c).captures.length) {
          expand(nb, { r: opt.to.r, c: opt.to.c })
        } else {
          results.push(nb)
        }
      }
    }
    expand(b, null)
    return results
  }

  const minimax = (b, depth, alpha, beta, player) => {
    if (depth === 0) return evaluate(b)
    const turns = generateTurns(b, player)
    if (!turns.length) return player === 2 ? -100000 : 100000
    const nextPlayer = player === 2 ? 1 : 2
    if (player === 2) {
      let best = -Infinity
      for (const t of turns) {
        best = Math.max(best, minimax(t, depth - 1, alpha, beta, nextPlayer))
        alpha = Math.max(alpha, best)
        if (beta <= alpha) break
      }
      return best
    }
    let best = Infinity
    for (const t of turns) {
      best = Math.min(best, minimax(t, depth - 1, alpha, beta, nextPlayer))
      beta = Math.min(beta, best)
      if (beta <= alpha) break
    }
    return best
  }

  useEffect(() => {
    if (turn !== 2 || winner) return
    const t = setTimeout(() => {
      const turns = generateTurns(board, 2)
      if (!turns.length) { setWinner(1); return }
      let bestBoard = turns[0]
      let bestScore = -Infinity
      for (const tb of turns) {
        const score = minimax(tb, 3, -Infinity, Infinity, 1) + Math.random() * 2
        if (score > bestScore) { bestScore = score; bestBoard = tb }
      }
      setBoard(bestBoard)
      const p1Count = bestBoard.flat().filter(p => p?.player === 1).length
      if (p1Count === 0) { setWinner(2); return }
      if (!hasAnyMove(bestBoard, 1)) { setWinner(2); return }
      setTurn(1)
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
        <div className="games-layout">
          <div className="games-body">
            {tab === 'velha' && <TicTacToe />}
            {tab === 'dama' && <Checkers />}
          </div>
          <aside className="games-list" aria-label="Lista de jogos">
            <h3>Jogos</h3>
            <button className={tab === 'velha' ? 'games-list-item active' : 'games-list-item'} onClick={() => setTab('velha')}>
              <span className="games-list-name">Jogo da Velha</span>
              <span className="games-list-tag">Contra a maquina</span>
            </button>
            <button className={tab === 'dama' ? 'games-list-item active' : 'games-list-item'} onClick={() => setTab('dama')}>
              <span className="games-list-name">Jogo da Dama</span>
              <span className="games-list-tag">Contra a maquina</span>
            </button>
            <div className="games-list-item soon" aria-disabled="true">
              <span className="games-list-name">Em breve</span>
              <span className="games-list-tag">Novo jogo</span>
            </div>
            <div className="games-list-item soon" aria-disabled="true">
              <span className="games-list-name">Em breve</span>
              <span className="games-list-tag">Novo jogo</span>
            </div>
          </aside>
        </div>
      </div>
    </div>
  )
}
