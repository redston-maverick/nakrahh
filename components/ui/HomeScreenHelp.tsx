"use client";

import { useState } from "react";
import { Segmented } from "./Segmented";
import { Sheet } from "./Sheet";
import styles from "./HomeScreenHelp.module.css";

type Platform = "ios" | "android";

const OPTIONS = [
  { value: "ios", label: "iPhone" },
  { value: "android", label: "Android" },
] as const satisfies readonly { value: Platform; label: string }[];

function detectPlatform(): Platform {
  return /iPhone|iPad|iPod/i.test(navigator.userAgent) ? "ios" : "android";
}

/** A quiet link that opens a three-step guide to pinning the app to the phone's home screen. */
export function HomeScreenHelp() {
  const [open, setOpen] = useState(false);
  const [platform, setPlatform] = useState<Platform>("android");

  return (
    <>
      <button
        type="button"
        className={styles.link}
        onClick={() => {
          setPlatform(detectPlatform());
          setOpen(true);
        }}
      >
        Add to home screen
      </button>
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title="Add to home screen"
      >
        <div className={styles.body}>
          <Segmented
            label="Phone"
            value={platform}
            options={OPTIONS}
            onChange={setPlatform}
          />
          <ol className={styles.steps}>
            {platform === "ios" ? (
              <>
                <Step n={1} icon={<SafariIcon />}>
                  Open this page in <strong>Safari</strong>.
                </Step>
                <Step n={2} icon={<ShareIcon />}>
                  Tap the <strong>Share</strong> button at the bottom of the
                  screen.
                </Step>
                <Step n={3} icon={<PlusSquareIcon />}>
                  Scroll down and tap <strong>Add to Home Screen</strong>, then{" "}
                  <strong>Add</strong>.
                </Step>
              </>
            ) : (
              <>
                <Step n={1} icon={<ChromeIcon />}>
                  Open this page in <strong>Chrome</strong>.
                </Step>
                <Step n={2} icon={<DotsIcon />}>
                  Tap the <strong>three dots</strong> at the top right.
                </Step>
                <Step n={3} icon={<PlusSquareIcon />}>
                  Tap <strong>Add to Home screen</strong> (or{" "}
                  <strong>Install app</strong>), then <strong>Add</strong>.
                </Step>
              </>
            )}
          </ol>
          <p className={styles.note}>
            Nakrahh then opens like an app, straight from your home screen.
          </p>
        </div>
      </Sheet>
    </>
  );
}

function Step({
  n,
  icon,
  children,
}: {
  n: number;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <li className={styles.step}>
      <span className={`tnum ${styles.number}`}>{n}</span>
      <span className={styles.icon}>{icon}</span>
      <span className={styles.text}>{children}</span>
    </li>
  );
}

const stroke = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

function SafariIcon() {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      {...stroke}
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M15.5 8.5l-2 5-5 2 2-5z" />
    </svg>
  );
}

function ShareIcon() {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      {...stroke}
      aria-hidden="true"
    >
      <path d="M12 15V4M8.5 7.5L12 4l3.5 3.5" />
      <path d="M7 11H5.5v9h13v-9H17" />
    </svg>
  );
}

function PlusSquareIcon() {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      {...stroke}
      aria-hidden="true"
    >
      <rect x="4" y="4" width="16" height="16" rx="4" />
      <path d="M12 8.5v7M8.5 12h7" />
    </svg>
  );
}

function ChromeIcon() {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      {...stroke}
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="3.5" />
      <path d="M12 8.5h8.2M9 13.8L4.9 6.7M15 13.8l-4.1 7.1" />
    </svg>
  );
}

function DotsIcon() {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <circle cx="12" cy="5.5" r="1.7" />
      <circle cx="12" cy="12" r="1.7" />
      <circle cx="12" cy="18.5" r="1.7" />
    </svg>
  );
}
