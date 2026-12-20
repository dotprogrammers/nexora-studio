import React, { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { ArrowRight, ArrowDownRight, AudioLines, Check, ChevronRight, Download, FileText, Files, ListChecks, Play } from 'lucide-react'
import './studio.css'
import './responsive.css'
import { Site, useSite } from './Site.jsx'
import { Brand, Top } from './PublicHeader.jsx'
import GuidedTour from './GuidedTour.jsx'
import ReleaseNotice from './ReleaseNotice.jsx'
import './homepage.css'
import './browser-controls.css'
import './landing.css'

// Edited excerpts from the three public sample projects. Keep their source and export paired.
const samples = [
  {
    key: 'sow', name: 'AtlasWalk', type: 'Word', source: 'AtlasWalk-SOW.docx',
    need: 'Agree on a client project', label: 'Statement of work',
    question: 'Which walks can a festival visitor take without using stairs?',
    brief: 'Help visitors compare twelve walks by duration, surface and step-free access. Let them share their selection and print an itinerary.',
    focus: 'A client and a designer can check the same list of requirements before work begins.'
  },
  {
    key: 'prd', name: 'Canopy Log', type: 'Markdown', source: 'Canopy-Log-PRD.md',
    need: 'Define a product idea', label: 'Product requirements',
    question: 'What happens when two volunteers inspect the same tree without a signal?',
    brief: 'Let volunteers save observations offline. When they reconnect, keep both reports so a coordinator can compare them without losing either original.',
    focus: 'The team can spot a missing requirement before it becomes a lost field report.'
  },
  {
    key: 'sop', name: 'ShelfRelay', type: 'PDF', source: 'ShelfRelay-SOP.pdf',
    need: 'Clarify a daily task', label: 'Team procedure',
    question: 'How can a librarian import a returns file twice without counting a book twice?',
    brief: 'Check returns at closing time. Flag invalid rows and skip repeat check-ins when someone imports the same file again.',
    focus: 'The evening shift can see what counts as a duplicate and what needs a second look.'
  }
]

const benefits = [
  [FileText, 'Agree on the scope', 'Pull the key requirements into one brief so your team and client can spot gaps early.'],
  [ListChecks, 'Know who’s responsible', 'Review proposed assignments, ask for changes and keep a record of what you approved.'],
  [AudioLines, 'Skip the status meeting', 'Send a PDF, slides or a narrated video with captions. Teammates can catch up on their own time.']
]

function TryDemo() {
  return <a className="landing-primary" href="/demo/login">Try the demo <span><ArrowRight aria-hidden="true"/></span></a>
}

function BriefPreview({ onExplore }) {
  return <div className="brief-stack">
    <article className="brief-paper" aria-label="Sample project brief">
      <div className="brief-head"><span><FileText aria-hidden="true"/> Project brief</span><span>Sample</span></div>
      <img className="brief-landscape" alt="" src="/atlaswalk.svg" width="880" height="360" fetchPriority="high"/>
      <div className="brief-copy">
        <h2>AtlasWalk</h2>
        <p>Help festival visitors find accessible walks. Filter twelve routes by walking time, surface and step-free access, then share the result.</p>
        {onExplore && <a href="#examples" onClick={onExplore}>Explore this example <ArrowDownRight aria-hidden="true"/></a>}
      </div>
    </article>
  </div>
}

function Examples({ current, choose }) {
  const sample = samples[current]
  return <section id="examples" className="example-section" aria-labelledby="example-title">
    <div>
      <div className="landing-label">Sample projects</div>
      <h2 id="example-title">Start with what you have.</h2>
      <p>Pick a project, then compare the original document with the brief, slides and video.</p>
      <div className="example-choices" role="group" aria-label="Choose a sample project">
        {samples.map((item, i) => <button key={item.key} type="button" aria-pressed={i === current}
          aria-controls="example-output" onClick={() => choose(i)}>
          <span>{item.need}<small>{item.label} · {item.type}</small></span>
          <ChevronRight aria-hidden="true"/>
        </button>)}
      </div>
    </div>
    <div className="example-frame" id="example-output" aria-live="polite" aria-atomic="true">
      <article key={sample.key} className="example-page">
        <div className="example-name"><Files aria-hidden="true"/>{sample.name}</div>
        <h3>{sample.question}</h3>
        <h4>Brief summary</h4>
        <p>{sample.brief}</p>
        <p className="example-benefit">{sample.focus}</p>
        <div className="example-downloads">
          <a download href={'/runs/sources/' + sample.source} aria-label={'Download ' + sample.name + ' source (' + sample.type + ')'}>
            <Download aria-hidden="true"/> Source · {sample.type}</a>
          <a className="output-download" download href={'/runs/' + sample.key + '.zip'} aria-label={'Download ' + sample.name + ' results (ZIP)'}>
            <Download aria-hidden="true"/> Results · ZIP</a>
        </div>
        <p className="archive-note">9 files including the brief, slides and captioned video.</p>
      </article>
    </div>
  </section>
}

function Landing() {
  const { site } = useSite()
  const [current, choose] = useState(0)

  useEffect(() => {
    // A direct link can arrive before React has mounted the destination.
    const id = location.hash.slice(1)
    if (['benefits', 'examples', 'tour'].includes(id)) {
      document.getElementById(id)?.scrollIntoView({behavior: 'instant'})
    }
  }, [])

  return <div className="landing">
    <a href="#overview" className="skip-link">Skip to main content</a>
    <Top/>
    <main id="overview" className="landing-wrap">
      <section className="landing-hero" aria-labelledby="landing-title">
        <div className="hero-message">
          <div className="landing-label"><span className="signal"/> Project briefs &amp; updates</div>
          <h1 id="landing-title">Turn rough notes into <em>a clear brief.</em></h1>
          <p>Paste your notes or upload a document. Nexora Studio helps your team agree on scope, see who’s responsible and share a narrated update.</p>
          <div className="landing-actions">
            <TryDemo/>
            {site.showTour && <a href="#tour" className="landing-watch"><Play aria-hidden="true"/> Watch the tour</a>}
          </div>
          <p className="demo-note"><Check aria-hidden="true"/> Try sample projects without an account.</p>
        </div>
        <BriefPreview onExplore={site.showRuns ? () => choose(0) : null}/>
      </section>

      <section id="benefits" className="landing-benefits" aria-label="What you get">
        {benefits.map(([Icon, title, copy]) => <div key={title}>
          <span className="benefit-icon"><Icon aria-hidden="true"/></span>
          <h2>{title}</h2>
          <p>{copy}</p>
        </div>)}
      </section>
      {site.showRuns && <Examples current={current} choose={choose}/>}
      {site.showTour && <GuidedTour landing/>}
      <section className="landing-invite" aria-labelledby="invite-title">
        <div>
          <h2 id="invite-title">Try a project for yourself.</h2>
          <p>Explore with sample data. Have an invitation? <a href="/login">Sign in to your workspace.</a></p>
        </div>
        <TryDemo/>
      </section>
    </main>
    <footer className="landing-wrap">
      <Brand/>
      {site.showRuns && <a href="#examples">Examples</a>}
      {site.showTour && <a href="#tour">Video tour</a>}
      <a href="/login">Sign in</a>
    </footer>
  </div>
}

createRoot(document.getElementById('root')).render(<><Site><Landing/></Site><ReleaseNotice/></>)
