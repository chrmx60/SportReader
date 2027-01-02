import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { clubStyle } from '../lib/club';
import { back, switchTab } from '../router';
import { toggle, useStore } from '../store';
import { Icon, type IconName } from './icons';
import { Pull } from './Pull';
import { Switch } from './Switch';

export interface FrameTab { id: string; label: string; icon: IconName; url: string }
interface Props {
  slug: string;
  name: string;
  short: string;
  sub?: string;
  colors: string[];
  logo: (size: number) => ComponentChildren;
  /** großer Kopf, nur für „Aktuell“ */
  big: boolean;
  /** eine Unterseite ist offen; `titled`, wenn sie selbst eine Überschrift der Ebene 1 hat */
  inner?: boolean;
  titled?: boolean;
  /** Zeitpunkt der Daten */
  at?: string;
  /** was Ziehen zusätzlich lädt */
  also?: () => Promise<unknown>;
  /** steht statt Name und Logo im großen Kopf, etwa das nächste Spiel */
  hero?: ComponentChildren;
  /** ohne eigene Farbe, für Ligen und Turniere */
  neutral?: boolean;
  tabs: FrameTab[];
  tab: string;
  children: ComponentChildren;
}

/** Kopf und Tabbar für alles, dem man folgen kann: Vereine und Sportarten. */
export function Frame({ slug, name, short, sub, colors, logo, big, inner, titled, at, also, hero: inside, neutral, tabs, tab, children }: Props) {
  const followed = useStore().followed.includes(slug);
  const hero = useRef<HTMLDivElement>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [switching, setSwitching] = useState(false);
  const named = big && !inside; // der Name steht groß im Kopf
  useEffect(() => {
    if (!hero.current || !named) return;
    setCollapsed(false);
    const io = new IntersectionObserver(([e]) => setCollapsed(!e.isIntersecting), { rootMargin: '-90px 0px 0px 0px' });
    io.observe(hero.current);
    return () => io.disconnect();
  }, [named]);
  return (
    <div class={`team${neutral ? ' neutral' : ''}`} style={neutral ? undefined : clubStyle({ colors })}>
      <header class={`club-bar${collapsed || !named ? ' collapsed' : ''}`}>
        <div>
          <button type="button" class="icon-button" aria-label="Zurück" onClick={back}><Icon name="back" size={22} /></button>
          <button type="button" class="club-mini" aria-label={`${short}, wechseln`} onClick={() => setSwitching(true)}>{logo(28)}<span class="name">{short}</span><Icon name="updown" size={14} /></button>
          {followed ? <span class="icon-button" /> : <button type="button" class="icon-button" aria-label={`${name} hinzufügen`} onClick={() => toggle(slug)}><Icon name="plus" size={22} /></button>}
        </div>
      </header>
      <Pull at={at} also={also} />
      {big ? (
        <div class="club-hero" ref={hero}>
          {inside ? <><h1 class="sr">{name}</h1>{inside}</> : <div class="club-id">
            {logo(76)}
            <span><h1 class="club-name">{name}</h1><span class="club-sub">{sub}</span></span>
          </div>}
        </div>
      ) : titled ? <p class="sr">{name}</p> : <h1 class="sr">{name}</h1>}
      <main class={`page${big ? '' : ' slim'}`} aria-label={inner ? undefined : tabs.find((t) => t.id === tab)?.label}>{children}</main>
      {tabs.length > 0 && <nav class="tabs" aria-label="Bereiche">
        {tabs.map((t) => (
          <a key={t.id} href={t.url} aria-current={t.id === tab ? 'page' : undefined}
            onClick={(e) => { e.preventDefault(); if (t.id === tab && !inner) scrollTo({ top: 0, behavior: 'smooth' }); else switchTab(t.url); }}>
            <Icon name={t.icon} size={24} /><span>{t.label}</span>
          </a>
        ))}
      </nav>}
      {switching && <Switch slug={slug} onClose={() => setSwitching(false)} />}
    </div>
  );
}

export const Missing = ({ children }: { children: ComponentChildren }) => (
  <main class="page">
    <button type="button" class="icon-button" aria-label="Zurück" onClick={back}><Icon name="back" size={22} /></button>
    {children}
  </main>
);
