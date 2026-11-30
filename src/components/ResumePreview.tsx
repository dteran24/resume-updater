"use client";

import React, { useEffect, useRef, useState } from "react";
import { Printer, Download, Copy, Check } from "lucide-react";
import { WindowChromeBar } from "@/components/Doodles";
import type { PageTarget, ResumeData } from "@/types/resume";
import { resumeToMarkdown } from "@/lib/markdown-export";

interface ResumePreviewProps {
  data: ResumeData;
  title?: string;
  pageTarget?: PageTarget;
}

// US Letter (8.5in x 11in) with @page margin 0.38in 0.48in -> 7.54in x 10.24in
// At 96dpi: printable width ~724px, printable height ~983px (keep safety buffer at 950px)
const LETTER_PRINT_WIDTH_PX = 724;
const LETTER_PRINT_HEIGHT_PX = 950;

export function ResumePreview({
  data,
  title = "resume",
  pageTarget = "1-page",
}: ResumePreviewProps) {
  const [copied, setCopied] = useState(false);
  const [printScale, setPrintScale] = useState(1);
  const contentRef = useRef<HTMLDivElement>(null);

  const isOnePage = pageTarget === "1-page";

  useEffect(() => {
    if (!isOnePage) {
      setPrintScale(1);
      return;
    }

    const el = contentRef.current;
    if (!el) return;

    const measure = () => {
      const width = el.clientWidth;
      const height = el.scrollHeight;
      if (!height) return;
      // If screen preview is wider than printable width, print wraps slightly taller
      const widthFactor =
        width > LETTER_PRINT_WIDTH_PX ? width / LETTER_PRINT_WIDTH_PX : 1;
      const estimatedPrintHeight = height * widthFactor;
      if (estimatedPrintHeight > LETTER_PRINT_HEIGHT_PX) {
        const nextScale = Math.max(
          0.72,
          Math.floor((LETTER_PRINT_HEIGHT_PX / estimatedPrintHeight) * 1000) /
            1000
        );
        setPrintScale(nextScale);
      } else {
        setPrintScale(1);
      }
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [data, isOnePage]);

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadMarkdown = () => {
    const md = resumeToMarkdown(data);
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const slug = (data.basics.name || title || "resume")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    a.href = url;
    a.download = `${slug || "resume"}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyMarkdown = async () => {
    const md = resumeToMarkdown(data);
    await navigator.clipboard.writeText(md);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const { basics, experience, projects, education, skills } = data;
  const contactItems = [
    basics.email,
    basics.phone,
    basics.location,
    ...basics.links,
  ]
    .map((s) => s.trim())
    .filter(Boolean);

  return (
    <div className="ph-card overflow-hidden print-container">
      <div className="no-print">
        <WindowChromeBar
          filename={`resume-preview.pdf — ATS-clean ${pageTarget} layout`}
          rightSlot={
            <div className="flex flex-wrap items-center gap-2">
              {isOnePage && (
                <span
                  className={`font-mono-label text-[10px] font-semibold px-2 py-0.5 rounded border ${
                    printScale < 1
                      ? "bg-[#FFFBEB] border-[#FDE68A] text-[#B45309]"
                      : "bg-[#ECFDF5] border-[#A7F3D0] text-[#047857]"
                  }`}
                  title={
                    printScale < 1
                      ? "PDF print will automatically scale slightly to guarantee 1 page."
                      : "Fits cleanly on 1 US Letter page."
                  }
                >
                  {printScale < 1
                    ? `1-page fit (${Math.round(printScale * 100)}%)`
                    : "Fits 1 page"}
                </span>
              )}
              <button
                type="button"
                onClick={handleCopyMarkdown}
                className="ph-btn-secondary inline-flex items-center gap-1 px-2.5 py-1 text-[11px]"
              >
                {copied ? (
                  <>
                    <Check className="w-3 h-3 text-[#059669]" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    Copy MD
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handleDownloadMarkdown}
                className="ph-btn-secondary inline-flex items-center gap-1 px-2.5 py-1 text-[11px]"
              >
                <Download className="w-3 h-3" />
                .md
              </button>
              <button
                type="button"
                onClick={handlePrint}
                className="ph-btn-primary inline-flex items-center gap-1 px-2.5 py-1 text-[11px]"
              >
                <Printer className="w-3 h-3" />
                Print / Save PDF
              </button>
            </div>
          }
        />
      </div>

      {/* Printable ATS Resume Sheet */}
      <div className="bg-[#F4F4F5] p-4 sm:p-6 print-container">
        <article
          id="resume-print-area"
          data-page-target={pageTarget}
          style={
            isOnePage
              ? ({ "--print-scale": String(printScale) } as React.CSSProperties)
              : undefined
          }
          className={`bg-white border border-[#E4E4E7] shadow-xs text-neutral-900 max-w-[760px] mx-auto ${
            isOnePage
              ? "p-6 sm:p-8 leading-[1.32]"
              : "p-8 sm:p-10 leading-relaxed"
          }`}
        >
          <div ref={contentRef}>
            <header
              className={`border-b border-neutral-300 ${
                isOnePage ? "pb-2 mb-2.5" : "pb-3 mb-4"
              }`}
            >
              <h1
                className={`font-bold tracking-tight text-neutral-950 ${
                  isOnePage ? "text-xl" : "text-2xl"
                }`}
              >
                {basics.name || "Your Name"}
              </h1>
              {basics.title && (
                <p
                  className={`font-medium text-neutral-700 mt-0.5 ${
                    isOnePage ? "text-xs" : "text-sm"
                  }`}
                >
                  {basics.title}
                </p>
              )}
              {contactItems.length > 0 && (
                <p
                  className={`text-neutral-600 flex flex-wrap gap-x-2 gap-y-0.5 ${
                    isOnePage ? "text-[11px] mt-1" : "text-xs mt-1.5"
                  }`}
                >
                  {contactItems.map((item, idx) => (
                    <span key={idx}>
                      {idx > 0 && <span className="mr-2 text-neutral-400">•</span>}
                      {item}
                    </span>
                  ))}
                </p>
              )}
            </header>

            {basics.summary.trim() && (
              <section className={isOnePage ? "mb-2.5" : "mb-4"}>
                <h2
                  className={`font-bold uppercase tracking-wider text-neutral-800 border-b border-neutral-200 ${
                    isOnePage
                      ? "text-[10.5px] pb-0.5 mb-1"
                      : "text-xs pb-1 mb-2"
                  }`}
                >
                  Summary
                </h2>
                <p
                  className={`text-neutral-800 whitespace-pre-line ${
                    isOnePage ? "text-[11.5px]" : "text-[13px]"
                  }`}
                >
                  {basics.summary.trim()}
                </p>
              </section>
            )}

            {experience.length > 0 && (
              <section className={isOnePage ? "mb-2.5" : "mb-4"}>
                <h2
                  className={`font-bold uppercase tracking-wider text-neutral-800 border-b border-neutral-200 ${
                    isOnePage
                      ? "text-[10.5px] pb-0.5 mb-1.5"
                      : "text-xs pb-1 mb-2.5"
                  }`}
                >
                  Experience
                </h2>
                <div className={isOnePage ? "space-y-2" : "space-y-3.5"}>
                  {experience.map((exp, idx) => {
                    const dateRange = [exp.startDate, exp.endDate]
                      .filter(Boolean)
                      .join(" – ");
                    const cleanBullets = exp.bullets
                      .map((b) => b.trim())
                      .filter(Boolean);
                    return (
                      <div key={exp.id || idx} className="resume-block">
                        <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                          <div
                            className={`font-semibold text-neutral-950 ${
                              isOnePage ? "text-[12px]" : "text-[13.5px]"
                            }`}
                          >
                            {exp.role || "Role"}
                            {exp.company && (
                              <span className="font-normal text-neutral-700">
                                {" "}
                                — {exp.company}
                              </span>
                            )}
                          </div>
                          <div
                            className={`text-neutral-600 ${
                              isOnePage ? "text-[11px]" : "text-xs"
                            }`}
                          >
                            {[dateRange, exp.location].filter(Boolean).join(" · ")}
                          </div>
                        </div>
                        {cleanBullets.length > 0 && (
                          <ul
                            className={`list-disc pl-4 text-neutral-800 ${
                              isOnePage
                                ? "mt-0.5 space-y-0.5 text-[11.5px]"
                                : "mt-1.5 pl-5 space-y-1 text-[13px]"
                            }`}
                          >
                            {cleanBullets.map((bullet, bIdx) => (
                              <li key={bIdx}>{bullet}</li>
                            ))}
                          </ul>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {projects.length > 0 && (
              <section className={isOnePage ? "mb-2.5" : "mb-4"}>
                <h2
                  className={`font-bold uppercase tracking-wider text-neutral-800 border-b border-neutral-200 ${
                    isOnePage
                      ? "text-[10.5px] pb-0.5 mb-1.5"
                      : "text-xs pb-1 mb-2.5"
                  }`}
                >
                  Projects
                </h2>
                <div className={isOnePage ? "space-y-1.5" : "space-y-3"}>
                  {projects.map((proj, idx) => {
                    const cleanBullets = proj.bullets
                      .map((b) => b.trim())
                      .filter(Boolean);
                    return (
                      <div key={proj.id || idx} className="resume-block">
                        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                          <span
                            className={`font-semibold text-neutral-950 ${
                              isOnePage ? "text-[12px]" : "text-[13.5px]"
                            }`}
                          >
                            {proj.name || "Project"}
                          </span>
                          {proj.technologies.length > 0 && (
                            <span
                              className={`text-neutral-600 ${
                                isOnePage ? "text-[11px]" : "text-xs"
                              }`}
                            >
                              {proj.technologies.join(", ")}
                            </span>
                          )}
                        </div>
                        {proj.description.trim() && (
                          <p
                            className={`text-neutral-800 mt-0.5 ${
                              isOnePage ? "text-[11.5px]" : "text-[13px]"
                            }`}
                          >
                            {proj.description.trim()}
                          </p>
                        )}
                        {cleanBullets.length > 0 && (
                          <ul
                            className={`list-disc pl-4 text-neutral-800 ${
                              isOnePage
                                ? "mt-0.5 space-y-0.5 text-[11.5px]"
                                : "mt-1 pl-5 space-y-1 text-[13px]"
                            }`}
                          >
                            {cleanBullets.map((bullet, bIdx) => (
                              <li key={bIdx}>{bullet}</li>
                            ))}
                          </ul>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {education.length > 0 && (
              <section className={isOnePage ? "mb-2.5" : "mb-4"}>
                <h2
                  className={`font-bold uppercase tracking-wider text-neutral-800 border-b border-neutral-200 ${
                    isOnePage
                      ? "text-[10.5px] pb-0.5 mb-1.5"
                      : "text-xs pb-1 mb-2"
                  }`}
                >
                  Education
                </h2>
                <div className={isOnePage ? "space-y-1" : "space-y-2"}>
                  {education.map((edu, idx) => {
                    const degreeLine = [edu.degree, edu.field]
                      .filter(Boolean)
                      .join(" in ");
                    const dates = [edu.startDate, edu.endDate]
                      .filter(Boolean)
                      .join(" – ");
                    return (
                      <div key={edu.id || idx} className="resume-block">
                        <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                          <div
                            className={`font-semibold text-neutral-950 ${
                              isOnePage ? "text-[11.5px]" : "text-[13px]"
                            }`}
                          >
                            {edu.institution}
                            {degreeLine && (
                              <span className="font-normal text-neutral-700">
                                {" "}
                                — {degreeLine}
                              </span>
                            )}
                          </div>
                          {dates && (
                            <span
                              className={`text-neutral-600 ${
                                isOnePage ? "text-[11px]" : "text-xs"
                              }`}
                            >
                              {dates}
                            </span>
                          )}
                        </div>
                        {edu.details.trim() && (
                          <p
                            className={`text-neutral-700 mt-0.5 ${
                              isOnePage ? "text-[11px]" : "text-xs"
                            }`}
                          >
                            {edu.details}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {skills.some((g) => g.items.length > 0) && (
              <section>
                <h2
                  className={`font-bold uppercase tracking-wider text-neutral-800 border-b border-neutral-200 ${
                    isOnePage
                      ? "text-[10.5px] pb-0.5 mb-1.5"
                      : "text-xs pb-1 mb-2"
                  }`}
                >
                  Skills
                </h2>
                <div
                  className={`text-neutral-800 ${
                    isOnePage
                      ? "space-y-0.5 text-[11.5px]"
                      : "space-y-1 text-[13px]"
                  }`}
                >
                  {skills
                    .filter((g) => g.items.length > 0)
                    .map((group, idx) => (
                      <div key={idx}>
                        <span className="font-semibold text-neutral-950">
                          {group.category || "Skills"}:{" "}
                        </span>
                        <span>{group.items.join(", ")}</span>
                      </div>
                    ))}
                </div>
              </section>
            )}
          </div>
        </article>
      </div>
    </div>
  );
}
