// One decorative SVG layer, independent of the 3D renderer and of project polling.
;(() => {
  if (document.getElementById('studio-ambient')) return
  const layer = document.createElement('div')
  layer.id = 'studio-ambient'
  layer.setAttribute('aria-hidden', 'true')
  const threads = (count, color, curve) => Array.from({length: count}, (_, i) => {
    const d = curve(i)
    const strand = '<path d="'+d+'" stroke="'+color+'" opacity="'+(0.08+0.07*Math.sin(i*.33+1))+'"/>'
    return i%4 !== 1 ? strand : strand+'<path d="'+d+'" class="trace" pathLength="1000" stroke="'+color+'" style="animation-delay:-'+i*1.7+'s;animation-duration:'+(21+i)+'s"/>'
  }).join('')
  layer.innerHTML = '<div class="aura"></div><div class="beacon"></div><div class="drift"><svg viewBox="0 0 1440 950" preserveAspectRatio="none" fill="none">'+
    threads(18, '#a78bfa', i => 'M -90 '+(68+i*12)+' C 350 '+(340+i*14)+' 920 '+(-260+i*21)+' 1530 '+(115+i*19))+
    threads(13, '#ec4899', i => 'M 1560 '+(473+i*13)+' C 1100 '+(280+i*32)+' 855 '+(990+i*6)+' 415 '+(1100+i*6))+
    threads(14, '#67e8f9', i => 'M -70 '+(415+i*17)+' C 310 '+(950+i*6)+' 500 '+(480+i*18)+' 1210 '+(1090+i*4))+
    '</svg></div>'
  document.body.prepend(layer)
  const query = matchMedia('(prefers-reduced-motion: reduce)')
  const key = 'studio.background.paused'
  let preference = false, frame = 0, x = .68, y = .23
  try { preference = localStorage.getItem(key)==='1' } catch {}
  const render = () => {
    frame = 0
    const shift = Math.sin(scrollY / 620)
    layer.style.setProperty('--drift-x', ((x-.5)*28+shift*8)+'px')
    layer.style.setProperty('--drift-y', ((y-.5)*25-shift*23)+'px')
    layer.style.setProperty('--beam-x', (x*100)+'%')
    layer.style.setProperty('--beam-y', (y*100)+'%')
  }
  function move(e) {
    if (e.clientX != null) {
      x = e.clientX / Math.max(1,innerWidth)
      y = e.clientY / Math.max(1,innerHeight)
    }
    if (!frame) frame = requestAnimationFrame(render)
  }
  function sync() {
    const off = query.matches || preference || document.documentElement.dataset.siteMotion === 'off'
    const paused = off || document.hidden
    layer.dataset.paused = String(paused)
    document.documentElement.dataset.still = String(off)
    document.querySelectorAll('[data-motion-control]').forEach(button => {
      button.title = button.ariaLabel = query.matches ? 'Background motion off in system settings' : off ? 'Resume background motion' : 'Pause background motion'
      button.setAttribute('aria-label',button.title)
      button.setAttribute('aria-pressed',String(!off))
      button.disabled = query.matches
    })
    for (const type of ['scroll','pointermove','pointerdown']) {
      if (paused) window.removeEventListener(type,move)
      else window.addEventListener(type,move,{passive:true})
    }
    if (paused) { cancelAnimationFrame(frame); frame = 0 }
    else render()
  }
  document.addEventListener('click', e => {
    if (!e.target.closest('[data-motion-control]') || query.matches) return
    preference = !preference
    try { localStorage.setItem(key,preference?'1':'0') } catch {}
    sync()
  })
  document.addEventListener('visibilitychange',sync)
  document.addEventListener('studio:motion',sync)
  query.addEventListener('change',sync)
  window.addEventListener('storage',e=>{if(e.key===key){preference=e.newValue==='1';sync()}})
  sync()
})()
