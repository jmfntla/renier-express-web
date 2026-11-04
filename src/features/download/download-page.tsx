import Image, { type StaticImageData } from "next/image";
import { buttonClass } from "@/components/ui/button";
import type { AppRelease } from "@/lib/server/app-release";
import notification from "./screens/02-notification.jpg";
import openWith from "./screens/03-open-with.jpg";
import playProtect from "./screens/04-play-protect.jpg";
import installAnyway from "./screens/05-install-anyway.jpg";
import install from "./screens/06-install.jpg";

type Screen = { image: StaticImageData; alt: string };
type Step = { title: string; body?: React.ReactNode; screens?: Screen[] };

const steps: Step[] = [
  {
    title: "Download the file",
    body: (
      <>
        If Chrome warns you, tap <strong>Download anyway</strong>.
      </>
    ),
  },
  {
    title: "Open it",
    body: (
      <>
        Tap the download notification. If asked, choose <strong>Package installer</strong>.
      </>
    ),
    screens: [
      { image: notification, alt: "The download complete notification." },
      {
        image: openWith,
        alt: "The Open with sheet with Package installer and Always circled.",
      },
    ],
  },
  {
    title: "Allow the install",
    body: (
      <>
        If Android asks, turn on <strong>Install unknown apps</strong> for your browser, then go
        back.
      </>
    ),
  },
  {
    title: "If Play Protect blocks it",
    body: (
      <>
        Tap <strong>More details</strong>, then <strong>Install anyway</strong>.
      </>
    ),
    screens: [
      { image: playProtect, alt: "The Play Protect dialog with More details circled." },
      {
        image: installAnyway,
        alt: "The expanded Play Protect dialog with Install anyway circled.",
      },
    ],
  },
  {
    title: "Tap Install",
    screens: [{ image: install, alt: "The install dialog with Install circled." }],
  },
];

const help = [
  { question: "Why does Android warn me?", answer: "The app is not on the Play Store yet." },
  { question: "Updating", answer: "Install the new version over the old one." },
  {
    question: "Can't find the file",
    answer: "Check Downloads in your browser menu, or the Files app.",
  },
  {
    question: "Nothing happens when I tap the file",
    answer: "In Settings, search for Install unknown apps and turn it on for your browser.",
  },
  {
    question: "App not installed",
    answer:
      "Uninstall your current version and try again. If it still fails, download the file again.",
  },
];

function megabytes(bytes: number) {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function Screens({ screens }: { screens: Screen[] }) {
  return (
    <details className="download-screens">
      <summary>{screens.length === 1 ? "Screenshot" : "Screenshots"}</summary>
      {screens.map((screen) => (
        <Image key={screen.alt} src={screen.image} alt={screen.alt} unoptimized loading="lazy" />
      ))}
    </details>
  );
}

/** The document layout: the download stays beside the steps, and on top on a phone. */
export function DownloadPage({ release }: { release?: AppRelease }) {
  return (
    <div className="page doc-page">
      <aside className="doc-aside">
        <h1 className="download-title">Renier Express for Android</h1>
        {release ? (
          <>
            {/* A plain link: this is a file from the API, which Link would try to prefetch. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a className={buttonClass({ block: true })} href="/download/android">
              Download
            </a>
            <p className="muted type-small">
              Version {release.version} · {megabytes(release.sizeBytes)}
            </p>
            <p className="muted type-small download-computer-note">
              Open this page on your phone to install.
            </p>
          </>
        ) : (
          <p className="muted">No Android build is available right now.</p>
        )}
      </aside>
      {release && (
        <div className="doc-body">
          <section aria-labelledby="install-title">
            <h2 id="install-title">Install</h2>
            <ol className="numbered-steps download-steps">
              {steps.map((step) => (
                <li key={step.title}>
                  <div>
                    <h3>{step.title}</h3>
                    {step.body && <p className="muted">{step.body}</p>}
                    {step.screens && <Screens screens={step.screens} />}
                  </div>
                </li>
              ))}
            </ol>
          </section>
          <section aria-labelledby="download-help-title">
            <h2 id="download-help-title">Help</h2>
            {help.map((item) => (
              <div key={item.question} className="doc-item">
                <h3>{item.question}</h3>
                <p>{item.answer}</p>
              </div>
            ))}
          </section>
        </div>
      )}
    </div>
  );
}
