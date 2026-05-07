import type { Metadata } from "next";
import { Suspense } from "react";
import SearchBar from "@/components/SearchBar";
import FeaturedGamesSection from "@/components/FeaturedGamesSection";
import { getFeaturedHottestGames } from "@/lib/featured-hottest-deals";

export const metadata: Metadata = {
  title: "KazuGames — Switch collections & friend lending",
  description:
    "Discover Nintendo Switch games, track your collection, and lend titles inside your friend group.",
};

export default async function HomePage() {
  const featuredGames = await getFeaturedHottestGames();
  return (
    <div className="relative z-10">
      {/* ── HERO ─────────────────────────────────── */}
      <section className="relative px-6 py-16 text-center overflow-hidden">
        {/* Ambient glow blobs */}
        <div
          className="absolute -top-24 left-1/2 -translate-x-1/2 w-[600px] h-[300px] rounded-full blur-[120px] pointer-events-none opacity-20 transition-colors duration-1000"
          style={{
            background:
              "radial-gradient(circle, var(--accent) 0%, transparent 70%)",
          }}
        />
        <div
          className="absolute top-0 left-1/4 w-[400px] h-[200px] rounded-full blur-[100px] pointer-events-none opacity-10 transition-colors duration-1000"
          style={{
            background:
              "radial-gradient(circle, var(--accent-secondary) 0%, transparent 70%)",
          }}
        />

        <div className="mx-auto flex w-full max-w-3xl flex-col items-center gap-7">
          {/* Main headline */}
          <h1 className="text-5xl leading-none font-display font-black uppercase tracking-tighter md:text-7xl">
            <span style={{ color: "var(--accent)" }}>DISCOVER.</span>{" "}
            <span style={{ color: "var(--accent-secondary)" }}>COLLECT.</span>{" "}
            <span style={{ color: "var(--text-primary)" }}>SHARE.</span>
          </h1>

          <p
            className="max-w-xl px-2 text-center text-sm leading-relaxed sm:text-base"
            style={{ color: "var(--text-muted)" }}
          >
            <strong style={{ color: "var(--text-primary)" }}>KazuGames</strong>{" "}
            is for Nintendo Switch players who want deal-aware browsing, a
            personal library, and simple lend/borrow with a{" "}
            <strong style={{ color: "var(--text-primary)" }}>
              private friend group
            </strong>
            —not a store.
          </p>

          {/* Search */}
          <div className="w-full max-w-2xl">
            <Suspense
              fallback={<div className="skeleton h-[50px] w-full rounded-md" />}
            >
              <SearchBar />
            </Suspense>
          </div>

          {/* Supporting "how it works" strip */}
          <div
            className="w-full max-w-xl rounded-lg border px-3 py-2.5 sm:px-4"
            style={{
              borderColor:
                "color-mix(in srgb, var(--border-subtle) 82%, transparent)",
              background: "var(--how-it-works-strip-bg)",
              boxShadow:
                "0 1px 12px color-mix(in srgb, var(--bg) 25%, transparent), inset 0 0 0 1px color-mix(in srgb, var(--text-muted) 10%, transparent)",
            }}
          >
            <p
              className="mb-2 text-[18px] font-display font-semibold uppercase tracking-[0.2em]"
              style={{ color: "var(--text-muted)" }}
            >
              <span
                className="inline-block"
                style={{
                  color:
                    "color-mix(in srgb, var(--accent) 72%, var(--text-muted))",
                  textShadow:
                    "0 0 4px color-mix(in srgb, var(--accent) 35%, transparent)",
                }}
              >
                ⬡
              </span>{" "}
              How It Works
            </p>
            <ul
              className="mx-auto flex w-fit max-w-full list-none flex-col items-stretch gap-1.5 text-center md:flex-row md:flex-wrap md:items-center md:justify-center md:gap-2 md:w-auto"
              role="list"
            >
              {[
                "1. Search for a Switch game",
                "2. Add games to your collection",
                "3. Lend games to your friends",
              ].map((item, idx) => (
                <li
                  key={item}
                  role="listitem"
                  className="flex w-full flex-col items-stretch md:inline-flex md:w-auto md:flex-row md:items-center md:gap-2"
                >
                  <span
                    className="inline-flex min-h-7 w-full items-center justify-center rounded-full border px-2 py-1 text-[12px] font-display uppercase tracking-[0.13em] md:w-auto"
                    style={{
                      color:
                        "color-mix(in srgb, var(--text-primary) 92%, var(--text-muted))",
                      borderColor: "var(--how-it-works-pill-border)",
                      background: "var(--how-it-works-pill-bg)",
                    }}
                  >
                    {item}
                  </span>
                  {idx < 2 ? (
                    <span
                      aria-hidden
                      className="mx-auto hidden h-px w-8 shrink-0 rounded-full md:mx-0 md:inline-block md:w-4"
                      style={{
                        background:
                          "linear-gradient(90deg, transparent, color-mix(in srgb, var(--text-muted) 65%, transparent), transparent)",
                      }}
                    />
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
      {/* ── FEATURED GAMES ───────────────────────── */}
      <section className="px-6 pb-24">
        <div className="max-w-6xl mx-auto">
          <div
            className="flex items-center justify-between mb-8 border-b pb-4"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <h2 className="text-xl font-bold font-display text-text-primary tracking-widest uppercase">
              <span style={{ color: "var(--accent)" }}>★</span> FEATURED GAMES
            </h2>
          </div>
          <FeaturedGamesSection games={featuredGames} />
        </div>
      </section>
    </div>
  );
}
