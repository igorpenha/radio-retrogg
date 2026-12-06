import { useState, useEffect, useMemo, useRef } from 'react'
import { X, Gamepad2 } from 'lucide-react'
import EmulatorPlayer from './EmulatorPlayer.jsx'
import { EMULATOR_GAMES } from '../config/emulatorGames.js'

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

// Linha vencedora ([a, b, c]) ou null, para desenhar o risco.
function velhaWinLine(board) {
  for (const line of LINES) {
    const [a, b, c] = line
    if (board[a] && board[a] === board[b] && board[a] === board[c]) return line
  }
  return null
}

// Posicao do risco sobre o tabuleiro (em % do tabuleiro, funciona em qualquer tamanho).
function velhaStrikeStyle(line) {
  const centers = ['16.67%', '50%', '83.33%']
  const [a, b] = line
  if (b - a === 1) return { top: centers[Math.floor(a / 3)], left: '3%', width: '94%', transform: 'translateY(-50%)' }
  if (b - a === 3) return { left: centers[a % 3], top: '3%', height: '94%', width: '6px', transform: 'translateX(-50%)' }
  return { left: '50%', top: '50%', width: '96%', transform: `translate(-50%, -50%) rotate(${a === 0 ? 45 : -45}deg)` }
}

function TicTacToe({ onScore }) {
  const [board, setBoard] = useState(Array(9).fill(null))
  const [xIsNext, setXIsNext] = useState(true)
  const [score, setScore] = useState({ X: 0, O: 0, E: 0 })
  const winner = velhaWinner(board)
  const winLine = velhaWinLine(board)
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
    if (winner === 'X') onScore?.('velha', 100)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [winner, draw])

  return (
    <div>
      <div className="games-board-velha">
        {winLine && (
          <div
            className="velha-strike"
            style={{ ...velhaStrikeStyle(winLine), background: winner === 'X' ? '#00e436' : '#ff2e88' }}
            aria-hidden="true"
          />
        )}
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

function Checkers({ onScore }) {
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

  useEffect(() => {
    if (winner === 1) onScore?.('dama', 100)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [winner])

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


// ---------------- Xadrez (sem tempo) ----------------
const CHESS_SYMBOLS = {
  w: { k: '\u2654', q: '\u2655', r: '\u2656', b: '\u2657', n: '\u2658', p: '\u2659' },
  b: { k: '\u265A', q: '\u265B', r: '\u265C', b: '\u265D', n: '\u265E', p: '\u265F' },
}
const CHESS_VALUES = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 }

function chessInitialBoard() {
  const back = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r']
  const b = Array.from({ length: 8 }, () => Array(8).fill(null))
  for (let c = 0; c < 8; c++) {
    b[0][c] = { type: back[c], color: 'b' }
    b[1][c] = { type: 'p', color: 'b' }
    b[6][c] = { type: 'p', color: 'w' }
    b[7][c] = { type: back[c], color: 'w' }
  }
  return b
}

function chessFindKing(board, color) {
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    if (board[r][c]?.type === 'k' && board[r][c].color === color) return { r, c }
  }
  return null
}

function chessAttacked(board, r, c, by) {
  const dir = by === 'w' ? -1 : 1
  // Peao
  for (const dc of [-1, 1]) {
    const pr = r - dir
    const pc = c + dc
    if (inBounds(pr, pc) && board[pr][pc]?.type === 'p' && board[pr][pc].color === by) return true
  }
  // Cavalo
  for (const [dr, dc] of [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]]) {
    const nr = r + dr, nc = c + dc
    if (inBounds(nr, nc) && board[nr][nc]?.type === 'n' && board[nr][nc].color === by) return true
  }
  // Rei
  for (const [dr, dc] of DIRS_KING) {
    const nr = r + dr, nc = c + dc
    if (inBounds(nr, nc) && board[nr][nc]?.type === 'k' && board[nr][nc].color === by) return true
  }
  // Torres e damas (retas)
  for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
    let step = 1
    while (inBounds(r + dr * step, c + dc * step)) {
      const piece = board[r + dr * step][c + dc * step]
      if (piece) {
        if (piece.color === by && (piece.type === 'r' || piece.type === 'q')) return true
        break
      }
      step++
    }
  }
  // Bispos e damas (diagonais)
  for (const [dr, dc] of DIRS_KING) {
    let step = 1
    while (inBounds(r + dr * step, c + dc * step)) {
      const piece = board[r + dr * step][c + dc * step]
      if (piece) {
        if (piece.color === by && (piece.type === 'b' || piece.type === 'q')) return true
        break
      }
      step++
    }
  }
  return false
}

function chessPseudoMoves(board, r, c) {
  const piece = board[r][c]
  if (!piece) return []
  const moves = []
  const add = (nr, nc) => {
    if (!inBounds(nr, nc)) return false
    const target = board[nr][nc]
    if (!target) { moves.push({ r: nr, c: nc }); return true }
    if (target.color !== piece.color) moves.push({ r: nr, c: nc })
    return false
  }
  if (piece.type === 'p') {
    const dir = piece.color === 'w' ? -1 : 1
    const startRow = piece.color === 'w' ? 6 : 1
    if (inBounds(r + dir, c) && !board[r + dir][c]) {
      moves.push({ r: r + dir, c })
      if (r === startRow && !board[r + dir * 2][c]) moves.push({ r: r + dir * 2, c })
    }
    for (const dc of [-1, 1]) {
      const nr = r + dir, nc = c + dc
      if (inBounds(nr, nc) && board[nr][nc] && board[nr][nc].color !== piece.color) moves.push({ r: nr, c: nc })
    }
  } else if (piece.type === 'n') {
    for (const [dr, dc] of [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]]) add(r + dr, c + dc)
  } else if (piece.type === 'k') {
    for (const [dr, dc] of [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]]) add(r + dr, c + dc)
  } else {
    const dirs = piece.type === 'r' ? [[-1, 0], [1, 0], [0, -1], [0, 1]] : piece.type === 'b' ? DIRS_KING : [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]]
    for (const [dr, dc] of dirs) {
      let step = 1
      while (add(r + dr * step, c + dc * step)) step++
    }
  }
  return moves
}

function chessApply(board, from, to) {
  const next = board.map(row => row.map(p => (p ? { ...p } : null)))
  const piece = next[from.r][from.c]
  next[from.r][from.c] = null
  if (piece.type === 'p' && (to.r === 0 || to.r === 7)) piece.type = 'q'
  next[to.r][to.c] = piece
  return next
}

function chessLegalMoves(board, color) {
  const all = []
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if (board[r][c]?.color !== color) continue
      for (const to of chessPseudoMoves(board, r, c)) {
        const next = chessApply(board, { r, c }, to)
        const king = chessFindKing(next, color)
        if (king && !chessAttacked(next, king.r, king.c, color === 'w' ? 'b' : 'w')) {
          all.push({ from: { r, c }, to })
        }
      }
    }
  }
  return all
}

function chessEvaluate(board) {
  let score = 0
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = board[r][c]
      if (!piece) continue
      const center = 1.5 - (Math.abs(3.5 - c) + Math.abs(3.5 - r)) / 7
      const s = CHESS_VALUES[piece.type] + center * 6
      score += piece.color === 'b' ? s : -s
    }
  }
  return score
}

function chessMinimax(board, depth, alpha, beta, color) {
  if (depth === 0) return chessEvaluate(board)
  const moves = chessLegalMoves(board, color)
  if (!moves.length) {
    const king = chessFindKing(board, color)
    const inCheck = king && chessAttacked(board, king.r, king.c, color === 'w' ? 'b' : 'w')
    if (inCheck) return color === 'b' ? -100000 : 100000
    return 0
  }
  const nextColor = color === 'w' ? 'b' : 'w'
  if (color === 'b') {
    let best = -Infinity
    for (const m of moves) {
      best = Math.max(best, chessMinimax(chessApply(board, m.from, m.to), depth - 1, alpha, beta, nextColor))
      alpha = Math.max(alpha, best)
      if (beta <= alpha) break
    }
    return best
  }
  let best = Infinity
  for (const m of moves) {
    best = Math.min(best, chessMinimax(chessApply(board, m.from, m.to), depth - 1, alpha, beta, nextColor))
    beta = Math.min(beta, best)
    if (beta <= alpha) break
  }
  return best
}

function Chess({ onScore }) {
  const [board, setBoard] = useState(chessInitialBoard)
  const [turn, setTurn] = useState('w')
  const [selected, setSelected] = useState(null)
  const [lastMove, setLastMove] = useState(null)
  const [result, setResult] = useState(null)

  const king = chessFindKing(board, turn)
  const inCheck = king && chessAttacked(board, king.r, king.c, turn === 'w' ? 'b' : 'w')
  const legal = useMemo(() => chessLegalMoves(board, turn), [board, turn])
  const targets = useMemo(() => {
    if (!selected) return []
    return legal.filter(m => m.from.r === selected.r && m.from.c === selected.c).map(m => m.to)
  }, [legal, selected])

  const captured = useMemo(() => {
    const count = { w: 0, b: 0 }
    const start = { p: 8, n: 2, b: 2, r: 2, q: 1 }
    const have = { w: { p: 0, n: 0, b: 0, r: 0, q: 0 }, b: { p: 0, n: 0, b: 0, r: 0, q: 0 } }
    board.forEach(row => row.forEach(p => { if (p && p.type !== 'k') have[p.color][p.type]++ }))
    for (const color of ['w', 'b']) for (const t of Object.keys(start)) count[color] = count[color] + (start[t] - have[color][t])
    return count
  }, [board])

  useEffect(() => {
    if (result === 'Xeque-mate! Voce venceu.') onScore?.('xadrez', 100)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result])

  const finishTurn = (next, nextTurn) => {
    setBoard(next)
    const moves = chessLegalMoves(next, nextTurn)
    if (!moves.length) {
      const k = chessFindKing(next, nextTurn)
      const check = k && chessAttacked(next, k.r, k.c, nextTurn === 'w' ? 'b' : 'w')
      setResult(check ? (nextTurn === 'w' ? 'Xeque-mate! A maquina venceu.' : 'Xeque-mate! Voce venceu.') : 'Empate por afogamento!')
      return
    }
    setTurn(nextTurn)
  }

  const doMove = (from, to) => {
    const next = chessApply(board, from, to)
    setSelected(null)
    setLastMove({ from, to })
    finishTurn(next, turn === 'w' ? 'b' : 'w')
  }

  const clickSquare = (r, c) => {
    if (result || turn !== 'w') return
    const piece = board[r][c]
    if (selected) {
      const target = targets.find(t => t.r === r && t.c === c)
      if (target) { doMove(selected, target); return }
    }
    if (piece?.color === 'w') setSelected(selected?.r === r && selected?.c === c ? null : { r, c })
    else setSelected(null)
  }

  // Maquina (pretas)
  useEffect(() => {
    if (turn !== 'b' || result) return
    const t = setTimeout(() => {
      const moves = chessLegalMoves(board, 'b')
      if (!moves.length) return
      let bestMove = moves[0]
      let bestScore = -Infinity
      for (const m of moves) {
        const score = chessMinimax(chessApply(board, m.from, m.to), 2, -Infinity, Infinity, 'w') + Math.random() * 4
        if (score > bestScore) { bestScore = score; bestMove = m }
      }
      const next = chessApply(board, bestMove.from, bestMove.to)
      setSelected(null)
      setLastMove(bestMove)
      finishTurn(next, 'w')
    }, 650)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turn, result])

  const reset = () => {
    setBoard(chessInitialBoard())
    setTurn('w')
    setSelected(null)
    setLastMove(null)
    setResult(null)
  }

  return (
    <div>
      <p className="games-status">
        {result || (turn === 'w' ? 'Sua vez (brancas)' : 'Vez da maquina (pretas)')}{inCheck && !result ? ' — Xeque!' : ''}
      </p>
      <p className="games-score">Capturadas — Voce: {captured.b} · Maquina: {captured.w}</p>
      <div className="games-board-dama">
        {board.map((row, r) => row.map((piece, c) => {
          const dark = (r + c) % 2 === 1
          const isTarget = targets.some(t => t.r === r && t.c === c)
          const isSelected = selected?.r === r && selected?.c === c
          const isLast = lastMove && ((lastMove.from.r === r && lastMove.from.c === c) || (lastMove.to.r === r && lastMove.to.c === c))
          return (
            <button
              key={`${r}-${c}`}
              className={`games-square ${dark ? 'dark' : 'light'} ${isSelected ? 'selected' : ''} ${isTarget ? 'target' : ''} ${isLast ? 'last' : ''}`}
              onClick={() => clickSquare(r, c)}
              aria-label={`Casa ${r + 1}-${c + 1}`}
            >
              {piece && (
                <span className={`chess-piece ${piece.color}`}>
                  {CHESS_SYMBOLS[piece.color][piece.type]}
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


// ---------------- Tetris (setas do teclado) ----------------
const TETRIS_WIDTH = 10
const TETRIS_HEIGHT = 20
const TETRIS_SHAPES = {
  I: { color: '#00e5ff', cells: [[0, 0, 0, 0], [1, 1, 1, 1], [0, 0, 0, 0], [0, 0, 0, 0]] },
  O: { color: '#ffd500', cells: [[1, 1], [1, 1]] },
  T: { color: '#7b2ff7', cells: [[0, 1, 0], [1, 1, 1], [0, 0, 0]] },
  S: { color: '#00e436', cells: [[0, 1, 1], [1, 1, 0], [0, 0, 0]] },
  Z: { color: '#ff2e88', cells: [[1, 1, 0], [0, 1, 1], [0, 0, 0]] },
  J: { color: '#ff6b00', cells: [[1, 0, 0], [1, 1, 1], [0, 0, 0]] },
  L: { color: '#00e436', cells: [[0, 0, 1], [1, 1, 1], [0, 0, 0]] },
}
const TETRIS_KEYS = Object.keys(TETRIS_SHAPES)
const tetrisEmptyBoard = () => Array.from({ length: TETRIS_HEIGHT }, () => Array(TETRIS_WIDTH).fill(null))
const tetrisRandomPiece = () => {
  const key = TETRIS_KEYS[Math.floor(Math.random() * TETRIS_KEYS.length)]
  return { key, color: TETRIS_SHAPES[key].color, cells: TETRIS_SHAPES[key].cells.map(row => row.slice()) }
}
const tetrisCollides = (board, cells, px, py) => {
  for (let r = 0; r < cells.length; r++) {
    for (let c = 0; c < cells[r].length; c++) {
      if (!cells[r][c]) continue
      const x = px + c
      const y = py + r
      if (x < 0 || x >= TETRIS_WIDTH || y >= TETRIS_HEIGHT) return true
      if (y >= 0 && board[y][x]) return true
    }
  }
  return false
}
const tetrisRotate = (cells) => cells[0].map((_, c) => cells.map(row => row[c]).reverse())

function Tetris({ onScore }) {
  const stateRef = useRef(null)
  const softDropRef = useRef(false)
  const [, setRender] = useState(0)
  const [running, setRunning] = useState(false)
  const [paused, setPaused] = useState(false)
  const [softDrop, setSoftDrop] = useState(false)
  const [level, setLevel] = useState(1)

  const refresh = () => setRender(v => v + 1)

  const newGame = () => {
    const next = tetrisRandomPiece()
    const piece = tetrisRandomPiece()
    stateRef.current = {
      board: tetrisEmptyBoard(),
      piece: { ...piece, x: 3, y: 0 },
      next,
      score: 0,
      lines: 0,
      gameOver: false,
    }
    setLevel(1)
    setPaused(false)
    setRunning(true)
    refresh()
  }

  const lockPiece = (g) => {
    const { board, piece } = g
    piece.cells.forEach((row, r) => row.forEach((cell, c) => {
      if (cell && piece.y + r >= 0) board[piece.y + r][piece.x + c] = piece.color
    }))
    let cleared = 0
    const kept = board.filter(row => {
      if (row.every(Boolean)) { cleared++; return false }
      return true
    })
    while (kept.length < TETRIS_HEIGHT) kept.unshift(Array(TETRIS_WIDTH).fill(null))
    g.board = kept
    if (cleared) {
      g.lines += cleared
      g.score += [0, 100, 300, 500, 800][cleared] * level
      setLevel(1 + Math.floor(g.lines / 10))
    }
    const nextPiece = g.next
    g.next = tetrisRandomPiece()
    g.piece = { ...nextPiece, x: 3, y: 0 }
    if (tetrisCollides(g.board, g.piece.cells, g.piece.x, g.piece.y)) {
      g.gameOver = true
      setRunning(false)
      if (g.score >= 100) onScore?.('tetris', g.score)
    }
  }

  const step = () => {
    const g = stateRef.current
    if (!g || !running || paused || g.gameOver) return
    if (!tetrisCollides(g.board, g.piece.cells, g.piece.x, g.piece.y + 1)) {
      g.piece.y += 1
      if (softDropRef.current) g.score += 1
    } else {
      lockPiece(g)
    }
    refresh()
  }

  const move = (dx) => {
    const g = stateRef.current
    if (!g || !running || paused || g.gameOver) return
    if (!tetrisCollides(g.board, g.piece.cells, g.piece.x + dx, g.piece.y)) g.piece.x += dx
    refresh()
  }

  const rotate = () => {
    const g = stateRef.current
    if (!g || !running || paused || g.gameOver) return
    const rotated = tetrisRotate(g.piece.cells)
    for (const kick of [0, -1, 1, -2, 2]) {
      if (!tetrisCollides(g.board, rotated, g.piece.x + kick, g.piece.y)) {
        g.piece.cells = rotated
        g.piece.x += kick
        break
      }
    }
    refresh()
  }

  const softStep = () => {
    const g = stateRef.current
    if (!g || !running || paused || g.gameOver) return
    step()
  }

  useEffect(() => {
    if (!running || paused) return undefined
    const speed = softDrop ? 50 : Math.max(100, 800 - (level - 1) * 70)
    const id = setInterval(step, speed)
    return () => clearInterval(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, paused, level, softDrop])

  useEffect(() => {
    const onKey = (e) => {
      const g = stateRef.current
      if (!g || !running) return
      if (e.key === 'ArrowLeft') { e.preventDefault(); move(-1) }
      else if (e.key === 'ArrowRight') { e.preventDefault(); move(1) }
      else if (e.key === 'ArrowUp') { e.preventDefault(); rotate() }
      else if (e.key === 'ArrowDown') {
        e.preventDefault()
        softDropRef.current = true
        setSoftDrop(true)
        softStep()
      }
    }
    const onKeyUp = (e) => {
      if (e.key === 'ArrowDown') { softDropRef.current = false; setSoftDrop(false) }
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('keyup', onKeyUp)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('keyup', onKeyUp)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, paused])

  const g = stateRef.current
  const display = g ? g.board.map(row => row.slice()) : tetrisEmptyBoard()
  if (g && !g.gameOver) {
    g.piece.cells.forEach((row, r) => row.forEach((cell, c) => {
      if (cell && g.piece.y + r >= 0 && g.piece.y + r < TETRIS_HEIGHT) display[g.piece.y + r][g.piece.x + c] = g.piece.color
    }))
  }

  return (
    <div>
      <p className="games-status">
        {g?.gameOver ? 'Fim de jogo!' : running ? (paused ? 'Pausado' : `Nivel ${level} — ${g?.lines || 0} linhas`) : 'Aperte Jogar para comecar'}
      </p>
      <p className="games-score">Pontos: {g?.score || 0} · Linhas: {g?.lines || 0} · Nivel: {level}</p>
      <div className="tetris-layout">
        <div className="tetris-board">
          {display.map((row, r) => row.map((cell, c) => (
            <div key={`${r}-${c}`} className="tetris-cell" style={cell ? { background: cell } : undefined} />
          )))}
        </div>
        <div className="tetris-side">
          <p className="tetris-label">Proxima</p>
          <div className="tetris-next">
            {(g?.next?.cells || []).map((row, r) => row.map((cell, c) => (
              <div key={`${r}-${c}`} className="tetris-cell" style={cell ? { background: g.next.color } : undefined} />
            )))}
          </div>
          <div className="tetris-buttons">
            {!running && <button className="games-btn" onClick={newGame}>{g ? 'Jogar de novo' : 'Jogar'}</button>}
            {running && <button className="games-btn" onClick={() => setPaused(v => !v)}>{paused ? 'Continuar' : 'Pausar'}</button>}
            {running && <button className="games-btn" onClick={newGame}>Recomecar</button>}
          </div>
        </div>
      </div>
      <div className="tetris-pad">
        <button onClick={() => move(-1)} aria-label="Mover para a esquerda">◀</button>
        <button onClick={rotate} aria-label="Girar peca">⟳</button>
        <button onClick={() => move(1)} aria-label="Mover para a direita">▶</button>
        <button onClick={softStep} aria-label="Acelerar queda">▼</button>
      </div>
      <p className="games-score">Setas: ◀ ▶ movem · ▲ gira · ▼ acelera a queda</p>
    </div>
  )
}


// ---------------- Cobrinha (setas do teclado) ----------------
const SNAKE_SIZE = 18
const snakeRandomFood = (snake) => {
  for (;;) {
    const food = { x: Math.floor(Math.random() * SNAKE_SIZE), y: Math.floor(Math.random() * SNAKE_SIZE) }
    if (!snake.some(seg => seg.x === food.x && seg.y === food.y)) return food
  }
}

function Snake({ onScore }) {
  const stateRef = useRef(null)
  const [, setRender] = useState(0)
  const [running, setRunning] = useState(false)
  const [paused, setPaused] = useState(false)
  const [best, setBest] = useState(0)

  const refresh = () => setRender(v => v + 1)

  const newGame = () => {
    const snake = [{ x: 9, y: 9 }, { x: 8, y: 9 }, { x: 7, y: 9 }]
    stateRef.current = {
      snake,
      dir: { x: 1, y: 0 },
      pendingDir: { x: 1, y: 0 },
      food: snakeRandomFood(snake),
      score: 0,
      gameOver: false,
    }
    setPaused(false)
    setRunning(true)
    refresh()
  }

  const setDir = (x, y) => {
    const g = stateRef.current
    if (!g || !running || paused) return
    if (g.dir.x === -x && g.dir.y === -y) return
    if (g.dir.x === x && g.dir.y === y) return
    g.pendingDir = { x, y }
  }

  const endGame = (g) => {
    g.gameOver = true
    setBest(b => Math.max(b, g.score))
    setRunning(false)
    if (g.score >= 50) onScore?.('snake', g.score)
    refresh()
  }

  const step = () => {
    const g = stateRef.current
    if (!g || g.gameOver) return
    g.dir = g.pendingDir
    const head = { x: g.snake[0].x + g.dir.x, y: g.snake[0].y + g.dir.y }
    if (head.x < 0 || head.x >= SNAKE_SIZE || head.y < 0 || head.y >= SNAKE_SIZE) {
      endGame(g)
      return
    }
    const eating = head.x === g.food.x && head.y === g.food.y
    const body = eating ? g.snake : g.snake.slice(0, -1)
    if (body.some(seg => seg.x === head.x && seg.y === head.y)) {
      endGame(g)
      return
    }
    g.snake = [head, ...body]
    if (eating) {
      g.score += 10
      g.food = snakeRandomFood(g.snake)
    }
    refresh()
  }

  const g = stateRef.current
  const speed = Math.max(70, 170 - Math.floor((g?.score || 0) / 50) * 15)

  useEffect(() => {
    if (!running || paused) return undefined
    const id = setInterval(step, speed)
    return () => clearInterval(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, paused, speed])

  useEffect(() => {
    const onKey = (e) => {
      if (!running || paused) return
      const dirs = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }
      const d = dirs[e.key]
      if (!d) return
      e.preventDefault()
      setDir(d[0], d[1])
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, paused])

  const snakeSet = new Set((g?.snake || []).map(seg => `${seg.x},${seg.y}`))
  const headKey = g?.snake?.[0] ? `${g.snake[0].x},${g.snake[0].y}` : ''
  const foodKey = g ? `${g.food.x},${g.food.y}` : ''

  return (
    <div>
      <p className="games-status">
        {g?.gameOver ? 'Fim de jogo!' : running ? (paused ? 'Pausado' : 'Coma as comidas magenta!') : 'Aperte Jogar para comecar'}
      </p>
      <p className="games-score">Pontos: {g?.score || 0} · Recorde: {best}</p>
      <div className="snake-layout">
        <div className="snake-board">
          {Array.from({ length: SNAKE_SIZE * SNAKE_SIZE }, (_, i) => {
            const x = i % SNAKE_SIZE
            const y = Math.floor(i / SNAKE_SIZE)
            const key = `${x},${y}`
            const isHead = key === headKey
            const isBody = snakeSet.has(key)
            const isFood = key === foodKey
            return (
              <div
                key={key}
                className="snake-cell"
                style={isFood ? { background: '#ff2e88' } : isHead ? { background: '#ffd500' } : isBody ? { background: '#00e436' } : undefined}
              />
            )
          })}
        </div>
        <div className="tetris-buttons">
          {!running && <button className="games-btn" onClick={newGame}>{g ? 'Jogar de novo' : 'Jogar'}</button>}
          {running && <button className="games-btn" onClick={() => setPaused(v => !v)}>{paused ? 'Continuar' : 'Pausar'}</button>}
          {running && <button className="games-btn" onClick={newGame}>Recomecar</button>}
        </div>
      </div>
      <div className="tetris-pad">
        <button onClick={() => setDir(0, -1)} aria-label="Mover para cima">▲</button>
        <button onClick={() => setDir(-1, 0)} aria-label="Mover para a esquerda">◀</button>
        <button onClick={() => setDir(0, 1)} aria-label="Mover para baixo">▼</button>
        <button onClick={() => setDir(1, 0)} aria-label="Mover para a direita">▶</button>
      </div>
      <p className="games-score">Setas: ◀ ▲ ▼ ▶ movem a cobrinha</p>
    </div>
  )
}


// ---------------- Pong ----------------
const PONG_W = 480
const PONG_H = 300
const PADDLE_W = 10
const PADDLE_H = 64
const PONG_BALL = 12
const PONG_WIN = 5

function Pong({ onScore }) {
  const stateRef = useRef(null)
  const [, setRender] = useState(0)
  const [running, setRunning] = useState(false)
  const [paused, setPaused] = useState(false)
  const keysRef = useRef({ up: false, down: false })
  const fieldRef = useRef(null)

  const refresh = () => setRender(v => v + 1)

  const resetBall = (g, dir) => {
    g.ball = { x: PONG_W / 2, y: PONG_H / 2, vx: 4 * dir, vy: (Math.random() * 2 - 1) * 3 }
  }

  const newGame = () => {
    const g = { playerY: PONG_H / 2, aiY: PONG_H / 2, ball: null, scoreP: 0, scoreA: 0, winner: null }
    resetBall(g, Math.random() < 0.5 ? -1 : 1)
    stateRef.current = g
    setPaused(false)
    setRunning(true)
    refresh()
  }

  const step = () => {
    const g = stateRef.current
    if (!g || g.winner) return
    if (keysRef.current.up) g.playerY = Math.max(PADDLE_H / 2, g.playerY - 7)
    if (keysRef.current.down) g.playerY = Math.min(PONG_H - PADDLE_H / 2, g.playerY + 7)
    const aiSpeed = 4.2
    if (g.aiY < g.ball.y - 6) g.aiY = Math.min(PONG_H - PADDLE_H / 2, g.aiY + aiSpeed)
    else if (g.aiY > g.ball.y + 6) g.aiY = Math.max(PADDLE_H / 2, g.aiY - aiSpeed)
    const b = g.ball
    b.x += b.vx
    b.y += b.vy
    if (b.y <= PONG_BALL / 2) { b.y = PONG_BALL / 2; b.vy = Math.abs(b.vy) }
    if (b.y >= PONG_H - PONG_BALL / 2) { b.y = PONG_H - PONG_BALL / 2; b.vy = -Math.abs(b.vy) }
    if (b.vx < 0 && b.x - PONG_BALL / 2 <= PADDLE_W + 6 && b.x > 6 && Math.abs(b.y - g.playerY) <= PADDLE_H / 2 + PONG_BALL / 2) {
      b.x = PADDLE_W + 6 + PONG_BALL / 2
      const offset = (b.y - g.playerY) / (PADDLE_H / 2)
      const speed = Math.min(9, Math.hypot(b.vx, b.vy) + 0.25)
      const angle = offset * 0.9
      b.vx = Math.cos(angle) * speed
      b.vy = Math.sin(angle) * speed
    }
    if (b.vx > 0 && b.x + PONG_BALL / 2 >= PONG_W - PADDLE_W - 6 && b.x < PONG_W - 6 && Math.abs(b.y - g.aiY) <= PADDLE_H / 2 + PONG_BALL / 2) {
      b.x = PONG_W - PADDLE_W - 6 - PONG_BALL / 2
      const offset = (b.y - g.aiY) / (PADDLE_H / 2)
      const speed = Math.min(9, Math.hypot(b.vx, b.vy) + 0.25)
      const angle = offset * 0.9
      b.vx = -Math.cos(angle) * speed
      b.vy = Math.sin(angle) * speed
    }
    if (b.x < -20) {
      g.scoreA += 1
      if (g.scoreA >= PONG_WIN) g.winner = 'O'
      else resetBall(g, Math.random() < 0.5 ? -1 : 1)
    }
    if (b.x > PONG_W + 20) {
      g.scoreP += 1
      if (g.scoreP >= PONG_WIN) { g.winner = 'X'; onScore?.('pong', 100) }
      else resetBall(g, Math.random() < 0.5 ? -1 : 1)
    }
    if (g.winner) setRunning(false)
    refresh()
  }

  useEffect(() => {
    if (!running || paused) return undefined
    const id = setInterval(step, 16)
    return () => clearInterval(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, paused])

  useEffect(() => {
    const down = (e) => {
      if (!running || paused) return
      if (e.key === 'ArrowUp') { e.preventDefault(); keysRef.current.up = true }
      if (e.key === 'ArrowDown') { e.preventDefault(); keysRef.current.down = true }
    }
    const up = (e) => {
      if (e.key === 'ArrowUp') keysRef.current.up = false
      if (e.key === 'ArrowDown') keysRef.current.down = false
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, paused])

  const g = stateRef.current

  const onMouseMove = (e) => {
    const el = fieldRef.current
    if (!el || !running || paused || !g) return
    const rect = el.getBoundingClientRect()
    const y = ((e.clientY - rect.top) / rect.height) * PONG_H
    g.playerY = Math.max(PADDLE_H / 2, Math.min(PONG_H - PADDLE_H / 2, y))
    refresh()
  }

  return (
    <div>
      <p className="games-status">
        {g?.winner ? (g.winner === 'X' ? 'Voce venceu!' : 'A maquina venceu!') : running ? (paused ? 'Pausado' : 'Primeiro a 5 pontos vence!') : 'Aperte Jogar para comecar'}
      </p>
      <p className="games-score">Voce {g?.scoreP || 0} x {g?.scoreA || 0} Maquina</p>
      <div
        className="pong-field"
        ref={fieldRef}
        onMouseMove={onMouseMove}
      >
        <div className="pong-midline" />
        {g && (
          <>
            <div className="pong-paddle pong-paddle-player" style={{ top: `${g.playerY - PADDLE_H / 2}px` }} />
            <div className="pong-paddle pong-paddle-ai" style={{ top: `${g.aiY - PADDLE_H / 2}px` }} />
            <div className="pong-ball" style={{ left: `${g.ball.x - PONG_BALL / 2}px`, top: `${g.ball.y - PONG_BALL / 2}px` }} />
          </>
        )}
      </div>
      <div className="tetris-buttons">
        {!running && <button className="games-btn" onClick={newGame}>{g ? 'Jogar de novo' : 'Jogar'}</button>}
        {running && <button className="games-btn" onClick={() => setPaused(v => !v)}>{paused ? 'Continuar' : 'Pausar'}</button>}
        {running && <button className="games-btn" onClick={newGame}>Recomecar</button>}
      </div>
      <div className="tetris-pad">
        <button
          onPointerDown={() => { keysRef.current.up = true }}
          onPointerUp={() => { keysRef.current.up = false }}
          onPointerLeave={() => { keysRef.current.up = false }}
          aria-label="Mover para cima"
        >▲</button>
        <button
          onPointerDown={() => { keysRef.current.down = true }}
          onPointerUp={() => { keysRef.current.down = false }}
          onPointerLeave={() => { keysRef.current.down = false }}
          aria-label="Mover para baixo"
        >▼</button>
      </div>
      <p className="games-score">Setas ▲ ▼ ou o mouse movem a sua raquete</p>
    </div>
  )
}

// ---------------- Campo Minado ----------------
const MINES_ROWS = 9
const MINES_COLS = 9
const MINES_COUNT = 10
const MINES_TOTAL = MINES_ROWS * MINES_COLS

function minesNeighbors(i) {
  const r = Math.floor(i / MINES_COLS)
  const c = i % MINES_COLS
  const out = []
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (!dr && !dc) continue
      const nr = r + dr
      const nc = c + dc
      if (nr >= 0 && nr < MINES_ROWS && nc >= 0 && nc < MINES_COLS) out.push(nr * MINES_COLS + nc)
    }
  }
  return out
}

function newMinesBoard(safeIndex) {
  const cells = Array.from({ length: MINES_TOTAL }, () => ({ mine: false, revealed: false, flagged: false, count: 0 }))
  const forbidden = new Set([safeIndex, ...minesNeighbors(safeIndex)])
  let placed = 0
  while (placed < MINES_COUNT) {
    const i = Math.floor(Math.random() * MINES_TOTAL)
    if (cells[i].mine || forbidden.has(i)) continue
    cells[i].mine = true
    placed++
  }
  cells.forEach((cell, i) => {
    if (!cell.mine) cell.count = minesNeighbors(i).filter(n => cells[n].mine).length
  })
  return cells
}

const MINES_NUMBER_COLORS = ['', '#00e5ff', '#00e436', '#ff2e88', '#ffd500', '#ff6b00', '#7b2ff7', '#fff', '#999']

function Minesweeper({ onScore }) {
  const [cells, setCells] = useState(() => Array.from({ length: MINES_TOTAL }, () => ({ mine: false, revealed: false, flagged: false, count: 0 })))
  const [status, setStatus] = useState('idle')
  const [flagMode, setFlagMode] = useState(false)
  const [seconds, setSeconds] = useState(0)

  useEffect(() => {
    if (status !== 'playing') return undefined
    const id = setInterval(() => setSeconds(s => s + 1), 1000)
    return () => clearInterval(id)
  }, [status])

  const flagsUsed = cells.filter(c => c.flagged).length

  const reset = () => {
    setCells(Array.from({ length: MINES_TOTAL }, () => ({ mine: false, revealed: false, flagged: false, count: 0 })))
    setStatus('idle')
    setSeconds(0)
    setFlagMode(false)
  }

  const reveal = (i) => {
    if (status === 'won' || status === 'lost') return
    let board = cells
    if (status === 'idle') {
      board = newMinesBoard(i)
      setStatus('playing')
    }
    const cell = board[i]
    if (cell.revealed || cell.flagged) return
    if (cell.mine) {
      setCells(board.map(c => (c.mine ? { ...c, revealed: true } : c)))
      setStatus('lost')
      return
    }
    const next = board.map(c => ({ ...c }))
    const stack = [i]
    while (stack.length) {
      const j = stack.pop()
      if (next[j].revealed || next[j].flagged) continue
      next[j].revealed = true
      if (next[j].count === 0) {
        for (const n of minesNeighbors(j)) {
          if (!next[n].revealed && !next[n].mine) stack.push(n)
        }
      }
    }
    setCells(next)
    if (next.filter(c => c.revealed).length === MINES_TOTAL - MINES_COUNT) {
      setStatus('won')
      onScore?.('campo', 100)
    }
  }

  const toggleFlag = (i) => {
    if (status === 'won' || status === 'lost') return
    const cell = cells[i]
    if (cell.revealed) return
    setCells(cells.map((c, j) => (j === i ? { ...c, flagged: !c.flagged } : c)))
  }

  const clickCell = (i) => {
    if (flagMode) toggleFlag(i)
    else reveal(i)
  }

  return (
    <div>
      <p className="games-status">
        {status === 'won' ? 'Voce venceu! Campo limpo!' : status === 'lost' ? 'Boom! Voce acertou uma mina!' : status === 'idle' ? 'Clique numa casa para comecar' : 'Encontre as 10 minas sem explodir!'}
      </p>
      <p className="games-score">Minas: {MINES_COUNT - flagsUsed} · Tempo: {seconds}s</p>
      <div className="mines-board">
        {cells.map((cell, i) => (
          <button
            key={i}
            className={`mines-cell${cell.revealed ? ' revealed' : ''}${cell.flagged ? ' flagged' : ''}${cell.revealed && cell.mine ? ' mine' : ''}`}
            onClick={() => clickCell(i)}
            onContextMenu={e => { e.preventDefault(); toggleFlag(i) }}
            aria-label={`Casa ${i + 1}`}
          >
            {cell.revealed
              ? cell.mine
                ? '💣'
                : cell.count > 0
                  ? <span style={{ color: MINES_NUMBER_COLORS[cell.count] }}>{cell.count}</span>
                  : ''
              : cell.flagged
                ? '⚑'
                : ''}
          </button>
        ))}
      </div>
      <div className="tetris-buttons">
        <button className="games-btn" onClick={() => setFlagMode(v => !v)}>{flagMode ? 'Modo: bandeira ⚑' : 'Modo: revelar'}</button>
        <button className="games-btn" onClick={reset}>Novo jogo</button>
      </div>
      <p className="games-score">Clique revela · Botao direito marca bandeira</p>
    </div>
  )
}


// ---------------- Domino ----------------
const DOMINO_PIPS = { 0: [], 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] }

function DominoPips({ value }) {
  return (
    <span className="domino-pips">
      {Array.from({ length: 9 }, (_, i) => (
        <span key={i} className={`domino-pip${DOMINO_PIPS[value].includes(i + 1) ? ' on' : ''}`} />
      ))}
    </span>
  )
}

function DominoTile({ left, right, onClick, selected, disabled, staticTile, horizontal }) {
  const inner = (
    <>
      <span className="domino-half"><DominoPips value={left} /></span>
      <span className="domino-half"><DominoPips value={right} /></span>
    </>
  )
  const cls = `domino-tile${selected ? ' selected' : ''}${horizontal ? ' horizontal' : ''}`
  if (staticTile) return <span className={cls}>{inner}</span>
  return (
    <button className={cls} onClick={onClick} disabled={disabled}>
      {inner}
    </button>
  )
}

function dominoMachineMove(hand, leftEnd, rightEnd) {
  const moves = []
  hand.forEach((t, i) => {
    if (t.a === leftEnd || t.b === leftEnd) moves.push({ i, side: 'left' })
    if (t.a === rightEnd || t.b === rightEnd) moves.push({ i, side: 'right' })
  })
  if (!moves.length) return null
  moves.sort((m1, m2) => {
    const t1 = hand[m1.i]
    const t2 = hand[m2.i]
    const p1 = t1.a + t1.b + (t1.a === t1.b ? 2 : 0)
    const p2 = t2.a + t2.b + (t2.a === t2.b ? 2 : 0)
    return p2 - p1
  })
  return moves[0]
}

function Domino({ onScore }) {
  const stateRef = useRef(null)
  const [, setRender] = useState(0)
  const [selected, setSelected] = useState(null)
  const [drawOpen, setDrawOpen] = useState(false)
  const refresh = () => setRender(v => v + 1)

  const deal = () => {
    const deck = []
    for (let a = 0; a <= 6; a++) for (let b = a; b <= 6; b++) deck.push({ a, b })
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      const tmp = deck[i]
      deck[i] = deck[j]
      deck[j] = tmp
    }
    const humanHand = deck.slice(0, 7)
    const machineHand = deck.slice(7, 14)
    const boneyard = deck.slice(14, 28)
    const bestDouble = hand => hand.reduce((m, t) => (t.a === t.b ? Math.max(m, t.a) : m), -1)
    const starter = bestDouble(humanHand) >= bestDouble(machineHand) ? 'human' : 'machine'
    stateRef.current = {
      humanHand,
      machineHand,
      boneyard,
      chain: [],
      turn: starter,
      passes: 0,
      winner: null,
      message: starter === 'human' ? 'Voce comeca! Jogue uma peca.' : 'A maquina comeca!',
    }
    setSelected(null)
    setDrawOpen(false)
    refresh()
  }

  // Pegar uma peca do monte (virada para baixo) na janelinha.
  const drawTile = (idx) => {
    const gg = stateRef.current
    if (!gg || gg.turn !== 'human' || gg.winner) return
    const tile = gg.boneyard[idx]
    if (!tile) return
    gg.boneyard = gg.boneyard.filter((_, i) => i !== idx)
    gg.humanHand = [...gg.humanHand, tile]
    const drawnPlayable = playableSides(gg, tile).length > 0
    gg.message = drawnPlayable ? 'Voce pegou uma peca que serve! Jogue ela.' : 'Voce pegou uma peca do monte.'
    if (drawnPlayable || gg.boneyard.length === 0) setDrawOpen(false)
    refresh()
  }

  useEffect(() => { deal() }, [])

  const ends = g => (g.chain.length ? { left: g.chain[0].left, right: g.chain[g.chain.length - 1].right } : null)

  const playableSides = (g, tile) => {
    if (!g.chain.length) return ['start']
    const e = ends(g)
    const sides = []
    if (tile.a === e.left || tile.b === e.left) sides.push('left')
    if (tile.a === e.right || tile.b === e.right) sides.push('right')
    return sides
  }

  const place = (tile, side, who) => {
    const g = stateRef.current
    if (!g || g.winner) return
    const hand = who === 'human' ? g.humanHand : g.machineHand
    const idx = hand.indexOf(tile)
    if (idx < 0) return
    let oriented
    if (!g.chain.length) oriented = { left: tile.a, right: tile.b }
    else if (side === 'left') {
      const e = ends(g)
      oriented = tile.a === e.left ? { left: tile.b, right: tile.a } : { left: tile.a, right: tile.b }
    } else {
      const e = ends(g)
      oriented = tile.a === e.right ? { left: tile.a, right: tile.b } : { left: tile.b, right: tile.a }
    }
    const nextHand = hand.filter((_, i) => i !== idx)
    const nextChain = side === 'left' ? [oriented, ...g.chain] : [...g.chain, oriented]
    if (who === 'human') g.humanHand = nextHand
    else g.machineHand = nextHand
    g.chain = nextChain
    g.passes = 0
    if (nextHand.length === 0) {
      g.winner = who
      g.message = who === 'human' ? 'Voce venceu! Zerou as pecas!' : 'A maquina venceu! Zerou as pecas!'
      if (who === 'human') onScore?.('domino', 100)
    } else {
      g.turn = who === 'human' ? 'machine' : 'human'
      g.message = who === 'human' ? 'Vez da maquina...' : 'Sua vez!'
    }
    setSelected(null)
    refresh()
  }

  const pass = who => {
    const g = stateRef.current
    if (!g || g.winner) return
    g.passes += 1
    if (g.passes >= 2) {
      const pips = hand => hand.reduce((sum, t) => sum + t.a + t.b, 0)
      const hp = pips(g.humanHand)
      const mp = pips(g.machineHand)
      if (hp < mp) {
        g.winner = 'human'
        g.message = `Jogo fechado! Voce venceu (${hp} x ${mp} pontos)!`
        onScore?.('domino', 100)
      } else if (mp < hp) {
        g.winner = 'machine'
        g.message = `Jogo fechado! A maquina venceu (${mp} x ${hp} pontos)!`
      } else {
        g.winner = 'draw'
        g.message = 'Jogo fechado! Empate!'
      }
    } else {
      g.turn = who === 'human' ? 'machine' : 'human'
      g.message = who === 'human' ? 'Voce nao tem peca, passou a vez.' : 'A maquina nao tem peca, passou a vez.'
    }
    refresh()
  }

  const g = stateRef.current

  // Sem peca para jogar: abre a janelinha do monte sozinha; se o monte
  // acabou, passa a vez automaticamente.
  useEffect(() => {
    const gg = stateRef.current
    if (!gg || gg.turn !== 'human' || gg.winner) return undefined
    if (!gg.chain.length) return undefined
    const hasMove = gg.humanHand.some(t => playableSides(gg, t).length > 0)
    if (hasMove) return undefined
    if (gg.boneyard.length > 0) {
      setDrawOpen(true)
      return undefined
    }
    const t = setTimeout(() => pass('human'), 800)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g?.turn, g?.humanHand.length, g?.chain.length, g?.boneyard.length, g?.winner])

  useEffect(() => {
    if (!g || g.turn !== 'machine' || g.winner) return undefined
    const t = setTimeout(() => {
      const gg = stateRef.current
      if (!gg || gg.turn !== 'machine' || gg.winner) return
      if (!gg.chain.length) {
        const best = [...gg.machineHand].filter(t => t.a === t.b).sort((x, y) => y.a - x.a)[0] || gg.machineHand[0]
        place(best, 'start', 'machine')
        return
      }
      const e = ends(gg)
      let move = dominoMachineMove(gg.machineHand, e.left, e.right)
      let safety = 0
      while (!move && gg.boneyard.length && safety < 20) {
        safety++
        const idx = Math.floor(Math.random() * gg.boneyard.length)
        gg.machineHand = [...gg.machineHand, gg.boneyard[idx]]
        gg.boneyard = gg.boneyard.filter((_, i) => i !== idx)
        move = dominoMachineMove(gg.machineHand, e.left, e.right)
      }
      if (!move) pass('machine')
      else place(gg.machineHand[move.i], move.side, 'machine')
    }, 700)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g?.turn, g?.chain.length, g?.winner])

  const onTileClick = (tile, idx) => {
    const gg = stateRef.current
    if (!gg || gg.turn !== 'human' || gg.winner) return
    const sides = playableSides(gg, tile)
    if (!sides.length) return
    if (sides.length === 1) place(tile, sides[0], 'human')
    else setSelected(idx)
  }

  const humanMoves = g && g.turn === 'human' && !g.winner
    ? g.humanHand.some(t => playableSides(g, t).length > 0)
    : true
  const selectedTile = selected !== null && g ? g.humanHand[selected] : null
  const selectedSides = selectedTile && g ? playableSides(g, selectedTile) : []

  return (
    <div className="domino-table-full">
      <p className="games-status">{g?.message || 'Embaralhando...'}</p>
      <p className="games-score">
        Voce: {g?.humanHand.length || 0} pecas · Maquina: {g?.machineHand.length || 0} pecas · Monte: {g?.boneyard.length || 0}
        {g?.chain.length ? ` · Pontas: ${g.chain[0].left} | ${g.chain[g.chain.length - 1].right}` : ''}
      </p>
      <p className="domino-area-label">Maquina — pecas viradas para baixo</p>
      <div className="domino-machine-hand" aria-label="Pecas da maquina">
        {(g?.machineHand || []).map((_, i) => (
          <span key={i} className="domino-back" />
        ))}
      </div>
      <div className="domino-chain">
        {!g?.chain.length && <span className="domino-chain-empty">Mesa vazia, jogue a primeira peca</span>}
        {(g?.chain || []).map((t, i) => (
          <DominoTile key={i} left={t.left} right={t.right} staticTile horizontal={t.left !== t.right} />
        ))}
      </div>
      <p className="domino-area-label">Suas pecas — so voce ve</p>
      <div className="domino-hand">
        {(g?.humanHand || []).map((t, i) => {
          const sides = g ? playableSides(g, t) : []
          const playable = g?.turn === 'human' && !g.winner && sides.length > 0
          return (
            <DominoTile
              key={`${t.a}-${t.b}`}
              left={t.a}
              right={t.b}
              selected={selected === i}
              disabled={!playable}
              onClick={() => onTileClick(t, i)}
            />
          )
        })}
      </div>
      {selectedTile && (
        <div className="tetris-buttons">
          <button className="games-btn" disabled={!selectedSides.includes('left')} onClick={() => place(selectedTile, 'left', 'human')}>◀ Esquerda</button>
          <button className="games-btn" disabled={!selectedSides.includes('right')} onClick={() => place(selectedTile, 'right', 'human')}>Direita ▶</button>
          <button className="games-btn" onClick={() => setSelected(null)}>Cancelar</button>
        </div>
      )}
      <div className="tetris-buttons">
        <button className="games-btn" onClick={deal}>Embaralhar</button>
      </div>
      <p className="games-score">Clique numa peca para jogar · 7 pecas para cada lado + 14 no monte</p>
      {drawOpen && g && (
        <div className="games-score-prompt" role="dialog" aria-label="Pegar peca do monte">
          <div className="games-score-prompt-box">
            <h3>Sem peca para jogar!</h3>
            <p>Pegue uma peca do monte (virada para baixo):</p>
            <div className="domino-boneyard">
              {g.boneyard.map((_, i) => (
                <button key={i} className="domino-back domino-back-pick" onClick={() => drawTile(i)} aria-label={`Pegar peca ${i + 1}`} />
              ))}
            </div>
            <p>Restam {g.boneyard.length} pecas no monte</p>
          </div>
        </div>
      )}
    </div>
  )
}

// ---------------- Sala ----------------
const GAME_NAMES = { velha: 'Velha', dama: 'Dama', xadrez: 'Xadrez', tetris: 'Tetris', snake: 'Cobrinha', pong: 'Pong', campo: 'Campo Minado', domino: 'Dominó' }
const GAME_ORDER = ['velha', 'dama', 'xadrez', 'tetris', 'snake', 'pong', 'campo', 'domino']

function loadScores() {
  try {
    const raw = localStorage.getItem('radioggxd_scores')
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed : []
  } catch { return [] }
}

export default function GamesRoom({ open, onClose }) {
  const [tab, setTab] = useState('velha')
  const [emulatorGame, setEmulatorGame] = useState(null)

  const pickGame = (t) => {
    setTab(t)
    setEmulatorGame(null)
  }
  const [scores, setScores] = useState(loadScores)
  const [pendingScore, setPendingScore] = useState(null)
  const [playerName, setPlayerName] = useState(() => {
    try { return localStorage.getItem('radioggxd_player') || '' } catch { return '' }
  })

  const reportScore = (game, points) => {
    setPendingScore(prev => prev || { game, points })
  }

  const saveScore = () => {
    if (!pendingScore) return
    const name = playerName.trim() || 'Jogador'
    const entry = { game: pendingScore.game, name, points: pendingScore.points, date: Date.now() }
    const next = [...scores, entry].sort((a, b) => b.points - a.points).slice(0, 50)
    setScores(next)
    try {
      localStorage.setItem('radioggxd_scores', JSON.stringify(next))
      localStorage.setItem('radioggxd_player', name)
    } catch { /* armazenamento indisponivel */ }
    setPendingScore(null)
  }

  if (!open) return null
  return (
    <div className="games-overlay" role="dialog" aria-modal="true" aria-label="Sala de jogos">
      <div className="games-modal">
        <div className="games-header">
          <h2><Gamepad2 size={18} /> SALA DE JOGOS</h2>
          <button className="games-close" onClick={onClose} aria-label="Fechar sala de jogos"><X size={18} /></button>
        </div>
        <div className="games-layout">
          <aside className="games-scores" aria-label="Recordes">
            <h3>Recordes</h3>
            {scores.length === 0 ? (
              <p className="games-scores-empty">Sem recordes ainda. Venca um jogo ou faca pontos para registrar!</p>
            ) : GAME_ORDER.map(game => {
              const top = scores.filter(e => e.game === game).slice(0, 3)
              if (!top.length) return null
              return (
                <div key={game} className="games-score-group">
                  <h4>{GAME_NAMES[game]}</h4>
                  {top.map((e, i) => (
                    <p key={`${e.date}-${i}`} className="games-score-row">
                      <span>{i + 1}. {e.name}</span><span>{e.points} pts</span>
                    </p>
                  ))}
                </div>
              )
            })}
          </aside>
          <div className="games-body">
            {emulatorGame ? (
              <EmulatorPlayer game={emulatorGame} onClose={() => setEmulatorGame(null)} />
            ) : (
              <>
                {tab === 'velha' && <TicTacToe onScore={reportScore} />}
                {tab === 'dama' && <Checkers onScore={reportScore} />}
                {tab === 'xadrez' && <Chess onScore={reportScore} />}
                {tab === 'tetris' && <Tetris onScore={reportScore} />}
                {tab === 'snake' && <Snake onScore={reportScore} />}
                {tab === 'pong' && <Pong onScore={reportScore} />}
                {tab === 'campo' && <Minesweeper onScore={reportScore} />}
                {tab === 'domino' && <Domino onScore={reportScore} />}
              </>
            )}
          </div>
          <aside className="games-list" aria-label="Lista de jogos">
            <h3>Jogos</h3>
            <button className={tab === 'velha' ? 'games-list-item active' : 'games-list-item'} onClick={() => pickGame('velha')}>
              <span className="games-list-name">Jogo da Velha</span>
              <span className="games-list-tag">Contra a maquina</span>
            </button>
            <button className={tab === 'dama' ? 'games-list-item active' : 'games-list-item'} onClick={() => pickGame('dama')}>
              <span className="games-list-name">Jogo da Dama</span>
              <span className="games-list-tag">Contra a maquina</span>
            </button>
            <button className={tab === 'xadrez' ? 'games-list-item active' : 'games-list-item'} onClick={() => pickGame('xadrez')}>
              <span className="games-list-name">Xadrez</span>
              <span className="games-list-tag">Contra a maquina</span>
            </button>
            <button className={tab === 'tetris' ? 'games-list-item active' : 'games-list-item'} onClick={() => pickGame('tetris')}>
              <span className="games-list-name">Tetris</span>
              <span className="games-list-tag">Setas do teclado</span>
            </button>
            <button className={tab === 'snake' ? 'games-list-item active' : 'games-list-item'} onClick={() => pickGame('snake')}>
              <span className="games-list-name">Cobrinha</span>
              <span className="games-list-tag">Setas do teclado</span>
            </button>
            <button className={tab === 'pong' ? 'games-list-item active' : 'games-list-item'} onClick={() => pickGame('pong')}>
              <span className="games-list-name">Pong</span>
              <span className="games-list-tag">Contra a maquina</span>
            </button>
            <button className={tab === 'campo' ? 'games-list-item active' : 'games-list-item'} onClick={() => pickGame('campo')}>
              <span className="games-list-name">Campo Minado</span>
              <span className="games-list-tag">9x9, 10 minas</span>
            </button>
            <button className={tab === 'domino' ? 'games-list-item active' : 'games-list-item'} onClick={() => pickGame('domino')}>
              <span className="games-list-name">Dominó</span>
              <span className="games-list-tag">Contra a maquina · 7 pecas + monte</span>
            </button>
          </aside>
          <aside className="games-emulators" aria-label="Emuladores">
            <h3>Emuladores</h3>
            {EMULATOR_GAMES.map(g => (
              <button key={g.id} className={emulatorGame?.id === g.id ? 'games-list-item active' : 'games-list-item'} onClick={() => setEmulatorGame(g)}>
                <span className="games-list-name">{g.title}</span>
                <span className="games-list-tag">{g.systemLabel} · Joystick / teclado</span>
              </button>
            ))}
            <p className="games-emulators-note">ROMs em public/roms/ no PC. Conecte o joystick e aperte qualquer botao para usar.</p>
          </aside>
        </div>
        {pendingScore && (
          <div className="games-score-prompt" role="dialog" aria-label="Registrar recorde">
            <div className="games-score-prompt-box">
              <h3>Novo recorde!</h3>
              <p>{GAME_NAMES[pendingScore.game]} — {pendingScore.points} pontos</p>
              <p>Qual o seu nome para registrar?</p>
              <input
                className="games-score-input"
                value={playerName}
                onChange={e => setPlayerName(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') saveScore() }}
                placeholder="Seu nome"
                maxLength={20}
                autoFocus
              />
              <div className="games-score-prompt-buttons">
                <button className="games-btn" onClick={saveScore}>Salvar</button>
                <button className="games-btn" onClick={() => setPendingScore(null)}>Agora nao</button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
