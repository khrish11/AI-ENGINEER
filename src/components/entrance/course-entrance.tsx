"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ChevronDown, Layers3 } from "lucide-react";
import { useAuthStatus } from "@/hooks/useAuthStatus";
import { SyncStatusBadge } from "@/components/sync-status-badge";
import { LossLandscapeView } from "@/components/landscape/loss-landscape";
import { descentPath, heightAt } from "@/components/landscape/surface-math";
import styles from "./entrance.module.css";

const surfaces = [
  { id: "valley", title: "Valley", description: "A curved valley guides the descent along its floor." },
  { id: "bowl", title: "Bowl", description: "Every downhill path leads toward a single minimum." },
  { id: "saddle", title: "Saddle", description: "The surface rises in one direction and falls in another." },
] as const;

const chapters = [
  { art: "math", title: "Math foundations", slug: "01-math-foundations", detail: "Vectors, derivatives and the optimization methods that turn a loss function into learning.", topics: ["Linear algebra", "Calculus", "Optimization"] },
  { art: "attention", title: "Transformers", slug: "07-transformers-deep-dive", detail: "Build self-attention and follow information through the architecture behind modern language models.", topics: ["Self-attention", "Positional encoding", "KV cache"] },
  { art: "agents", title: "Agent engineering", slug: "14-agent-engineering", detail: "Connect models to tools, give them memory and evaluate how they perform across multiple steps.", topics: ["Tool use", "Memory", "Agent evaluation"] },
  { art: "serving", title: "Infrastructure & production", slug: "17-infrastructure-and-production", detail: "Take a trained model into service, then measure its latency, throughput and cost.", topics: ["Quantization", "Serving", "Observability"] },
];

function Wordmark() {
  return <span className={styles.brand}><span className={styles.mark}><Layers3 size={22} aria-hidden="true" /></span>AI Engineer OS</span>;
}

function LossLandscape() {
  const [selection, setSelection] = useState(0);
  const surface = surfaces[selection];
  const path = descentPath(surface.id);
  const startPoint = path[0];
  const endPoint = path[path.length - 1];
  const startLoss = heightAt(surface.id, startPoint[0], startPoint[2]) + 0.65;
  const endLoss = heightAt(surface.id, endPoint[0], endPoint[2]) + 0.65;

  return (
    <figure className={styles.figure} aria-label="Explore a loss landscape">
      <div className={styles.figureHeader}>
        <span className={styles.figureTitle}>Loss landscape</span>
        <span className={styles.figureMeta} aria-label="Simulated loss trajectory">
          <span className={styles.legend}><i aria-hidden="true" /> Descent path</span>
          <span className={styles.lossReadout}>L: {startLoss.toFixed(2)} → {endLoss.toFixed(2)}</span>
        </span>
      </div>
      <LossLandscapeView kind={surface.id} />
      <figcaption className={styles.figureCaption}>
        <div className={styles.switcher} role="group" aria-label="Loss surface">
          {surfaces.map((option, index) => <button type="button" key={option.id} aria-pressed={selection === index} onClick={() => setSelection(index)}>{option.title}</button>)}
        </div>
        <p aria-live="polite">{surface.description}</p>
      </figcaption>
    </figure>
  );
}

export function CourseEntrance() {
  const { authStatus, settled } = useAuthStatus();
  const signedIn = settled && authStatus.authenticated;

  return (
    <div className={styles.entrance}>
      <header className={styles.header}>
        <div className={styles.frame}>
          <a className={styles.home} href="#main-content" aria-label="AI Engineer OS home"><Wordmark /></a>
          <nav className={styles.nav} aria-label="Course navigation">
            <a href="#curriculum">Curriculum</a><Link href="/roadmap/paths">Learning paths</Link><Link href="/resources">Resources</Link>
          </nav>
          <Link className={styles.account} href={signedIn ? "/dashboard" : "/settings?callbackUrl=/dashboard#account"} data-testid={signedIn ? "landing-dashboard-cta" : undefined}>
            {signedIn ? "Dashboard" : "Sign in"}
          </Link>
        </div>
      </header>
      <main id="main-content" tabIndex={-1}>
        <section className={styles.hero}>
          <div className={styles.frame}>
            <div className={styles.heroCopy}>
              <h1>AI engineering<br /><em>from scratch.</em></h1>
              <p className={styles.intro}>An open-source course in building AI systems. Start with the math, write the algorithms, and take a model all the way to production.</p>
              <div className={styles.actions}>
                <Link className={styles.primary} href={signedIn ? "/dashboard" : "/settings?callbackUrl=/dashboard#account"} data-testid={signedIn ? "landing-dashboard-hero-cta" : undefined}>{signedIn ? "Open dashboard" : "Start learning"} <ArrowRight size={18} aria-hidden="true" /></Link>
                <a className={styles.secondary} href="#curriculum">Explore curriculum</a>
              </div>
            </div>
            <LossLandscape />
          </div>
        </section>
        <div className={styles.statBand}><dl className={styles.stats} aria-label="Curriculum at a glance">
          <div><dt>Curriculum phases</dt><dd>20</dd></div>
          <div><dt>Canonical lessons</dt><dd>542</dd></div>
          <div><dt>Career tracks</dt><dd>7</dd></div>
        </dl></div>
        <section className={styles.index} id="curriculum" aria-labelledby="curriculum-heading">
          <div className={styles.frame}>
            <div className={styles.indexIntro}><h2 id="curriculum-heading">Inside the<br /><em>curriculum.</em></h2>
              <p>Explore four phases from the course, or browse the full sequence at your own pace.</p>
              <Link className={styles.indexLink} href="/curriculum">View all 20 phases</Link>
            </div>
            <div className={styles.chapters}>{chapters.map((chapter, index) => (
              <details key={chapter.slug} name="course-chapters" open={index === 0}>
                <summary>
                  <Image src={`/phase-studies/${chapter.art}.webp`} alt="" width={64} height={64} unoptimized />
                  <span>{chapter.title}</span><ChevronDown size={17} aria-hidden="true" />
                </summary>
                <div className={styles.chapterBody}><p>{chapter.detail}</p><ul className={styles.topics} aria-label="Topics covered">{chapter.topics.map((topic) => <li key={topic}>{topic}</li>)}</ul><Link href={`/curriculum/${chapter.slug}`}>Open phase {chapter.slug.slice(0, 2)}</Link></div>
              </details>
            ))}</div>
          </div>
        </section>
      </main>
      <footer className={styles.footer}><div className={styles.frame}>
        <div><Wordmark /><p>Based on the MIT-licensed curriculum by Rohit Ghumare and contributors.</p></div>
        <div className={styles.footerLinks}><Link href="/roadmap/paths">Learning paths</Link><Link href="/resources">Resources</Link><Link href="/settings">Settings</Link><a href="https://github.com/rohitg00/ai-engineering-from-scratch">Source curriculum</a><SyncStatusBadge /></div>
      </div></footer>
    </div>
  );
}
