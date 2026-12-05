const { app, BrowserWindow, shell } = require('electron')
const { createReadStream } = require('node:fs')
const { stat } = require('node:fs/promises')
const { createServer } = require('node:http')
const { extname, isAbsolute, join, normalize, resolve, sep } = require('node:path')

const mimeTypes = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
}

let contentServer
let contentOrigin

function openExternalUrl(url) {
  if (!/^https?:\/\//i.test(url)) return
  shell.openExternal(url).catch((error) => {
    console.error('Unable to open external URL:', error)
  })
}

async function startContentServer() {
  const distDirectory = resolve(app.getAppPath(), 'dist')

  contentServer = createServer(async (request, response) => {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      response.writeHead(405).end()
      return
    }

    let pathname
    try {
      pathname = decodeURIComponent(new URL(request.url, 'http://127.0.0.1').pathname)
    } catch {
      response.writeHead(400).end()
      return
    }

    const relativePath = normalize(pathname.replace(/^[/\\]+/, ''))
    if (isAbsolute(relativePath) || relativePath === '..' || relativePath.startsWith(`..${sep}`)) {
      response.writeHead(403).end()
      return
    }

    let filePath = resolve(distDirectory, relativePath || 'index.html')
    if (filePath !== distDirectory && !filePath.startsWith(`${distDirectory}${sep}`)) {
      response.writeHead(403).end()
      return
    }

    try {
      const fileInfo = await stat(filePath)
      if (!fileInfo.isFile()) throw new Error('Requested path is not a file')
    } catch {
      if (extname(pathname)) {
        response.writeHead(404).end()
        return
      }
      filePath = join(distDirectory, 'index.html')
    }

    response.setHeader('Content-Type', mimeTypes[extname(filePath).toLowerCase()] ?? 'application/octet-stream')
    const stream = createReadStream(filePath)
    stream.on('error', (error) => {
      console.error('Unable to read packaged app file:', error)
      if (!response.headersSent) response.writeHead(500)
      response.end()
    })
    if (request.method === 'HEAD') {
      response.end()
      stream.destroy()
      return
    }
    stream.pipe(response)
  })

  await new Promise((resolveListen, rejectListen) => {
    contentServer.once('error', rejectListen)
    contentServer.listen(0, '127.0.0.1', () => {
      contentServer.removeListener('error', rejectListen)
      const address = contentServer.address()
      if (!address || typeof address === 'string') {
        rejectListen(new Error('Could not determine local app server address'))
        return
      }
      contentOrigin = `http://127.0.0.1:${address.port}`
      resolveListen()
    })
  })
}

function createMainWindow() {
  const window = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 360,
    minHeight: 640,
    backgroundColor: '#0a0b12',
    icon: join(app.getAppPath(), 'build', 'radio_sunset_desktop.ico'),
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  })

  window.once('ready-to-show', () => window.show())
  window.webContents.setWindowOpenHandler(({ url }) => {
    openExternalUrl(url)
    return { action: 'deny' }
  })
  window.webContents.on('will-navigate', (event, url) => {
    if (new URL(url).origin === contentOrigin) return
    event.preventDefault()
    openExternalUrl(url)
  })
  window.loadURL(contentOrigin).catch((error) => {
    console.error('Unable to load Radio Sunset:', error)
    app.quit()
  })
}

app.whenReady()
  .then(async () => {
    await startContentServer()
    createMainWindow()
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createMainWindow()
    })
  })
  .catch((error) => {
    console.error('Unable to start Radio Sunset:', error)
    app.quit()
  })

app.on('before-quit', () => {
  contentServer?.close()
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
