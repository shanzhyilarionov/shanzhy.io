"use client";

import Tesseract from "../components/tesseract";
import styles from "./page.module.css";

const website = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: "Shanzhy",
  url: "https://shanzhy.io/",
};

export default function Page() {
  return (
    <main className={styles.home}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(website) }}
      />
      <div className={styles.tesseractLayer}>
        <Tesseract />
      </div>
    </main>
  );
}
