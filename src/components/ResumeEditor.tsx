"use client";

import React, { useRef, useState } from "react";
import { Loader2, Plus, Sparkles, Trash2, X } from "lucide-react";
import type {
  EducationItem,
  ExperienceItem,
  ProjectItem,
  ResumeData,
  SkillGroup,
} from "@/types/resume";

interface ResumeEditorProps {
  value: ResumeData;
  onChange: (next: ResumeData) => void;
  compact?: boolean;
}

function linesToArray(text: string): string[] {
  return text.split("\n");
}

function arrayToLines(items: string[]): string {
  return items.join("\n");
}

function SkillTagInput({
  items,
  onChange,
}: {
  items: string[];
  onChange: (next: string[]) => void;
}) {
  const [draft, setDraft] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const addSkills = (raw: string) => {
    const parts = raw
      .split(/[,;•|\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length === 0) return;
    const seen = new Set(items.map((s) => s.toLowerCase()));
    const next = [...items];
    for (const part of parts) {
      const key = part.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        next.push(part);
      }
    }
    if (next.length !== items.length) {
      onChange(next);
    }
  };

  const removeAt = (index: number) => {
    onChange(items.filter((_, i) => i !== index));
  };

  const commitDraft = () => {
    if (draft.trim()) {
      addSkills(draft);
      setDraft("");
    }
  };

  return (
    <div
      onClick={() => inputRef.current?.focus()}
      className="ph-input flex-1 flex flex-wrap items-center gap-1.5 px-2.5 py-1.5 min-h-[38px] cursor-text focus-within:border-[#0D9488] focus-within:shadow-[0_0_0_3px_rgba(13,148,136,0.14)]"
    >
      {items.map((item, i) => (
        <span
          key={`${item}-${i}`}
          className="inline-flex items-center gap-1 rounded-md bg-[#F0FDFA] border border-[#99F6E4] px-2 py-0.5 text-xs font-medium text-[#0F766E]"
        >
          <span>{item}</span>
          <button
            type="button"
            aria-label={`Remove ${item}`}
            onClick={(e) => {
              e.stopPropagation();
              removeAt(i);
            }}
            className="rounded p-0.5 text-[#0D9488] hover:text-[#DC2626] hover:bg-[#FEE2E2] transition-colors"
          >
            <X className="w-3 h-3" />
          </button>
        </span>
      ))}
      <input
        ref={inputRef}
        type="text"
        value={draft}
        onChange={(e) => {
          const val = e.target.value;
          if (val.includes(",")) {
            const segments = val.split(",");
            const tail = segments.pop() ?? "";
            const toAdd = segments.join(",");
            if (toAdd.trim()) addSkills(toAdd);
            setDraft(tail);
          } else {
            setDraft(val);
          }
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === ",") {
            e.preventDefault();
            commitDraft();
          } else if (e.key === "Tab" && draft.trim()) {
            e.preventDefault();
            commitDraft();
          } else if (e.key === "Backspace" && !draft && items.length > 0) {
            removeAt(items.length - 1);
          }
        }}
        onPaste={(e) => {
          const pasted = e.clipboardData.getData("text");
          if (/[,;•|\n]/.test(pasted)) {
            e.preventDefault();
            addSkills(draft ? `${draft},${pasted}` : pasted);
            setDraft("");
          }
        }}
        onBlur={commitDraft}
        placeholder={
          items.length === 0
            ? "TypeScript, Go, PostgreSQL (Enter or comma to add)"
            : "Add skill..."
        }
        className="flex-1 min-w-[140px] bg-transparent text-sm text-[#111827] placeholder:text-[#9CA3AF] focus:outline-none py-0.5"
      />
    </div>
  );
}

export function ResumeEditor({
  value,
  onChange,
  compact = false,
}: ResumeEditorProps) {
  const [improvingKey, setImprovingKey] = useState<string | null>(null);
  const [improveTips, setImproveTips] = useState<Record<string, string>>({});

  const improveBullets = async (
    key: string,
    bullets: string[],
    roleLabel: string,
    apply: (nextBullets: string[]) => void
  ) => {
    const rawText = bullets.map((b) => b.trim()).filter(Boolean).join("\n");
    if (!rawText || improvingKey) return;
    setImprovingKey(key);
    try {
      const res = await fetch("/api/pool/improve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: rawText,
          roleLabel,
          multiLine: true,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to improve bullets");
      if (json.improvedText) {
        const nextLines = String(json.improvedText)
          .split("\n")
          .map((line) => line.replace(/^[-•]\s*/, "").trim())
          .filter(Boolean);
        if (nextLines.length > 0) {
          apply(nextLines);
        }
      }
      setImproveTips((prev) => ({
        ...prev,
        [key]: json.coachingTip || "",
      }));
    } catch (err) {
      setImproveTips((prev) => ({
        ...prev,
        [key]:
          err instanceof Error ? err.message : "Failed to improve bullets with AI.",
      }));
    } finally {
      setImprovingKey(null);
    }
  };

  const updateBasics = (patch: Partial<ResumeData["basics"]>) => {
    onChange({
      ...value,
      basics: { ...value.basics, ...patch },
    });
  };

  const updateExperience = (idx: number, patch: Partial<ExperienceItem>) => {
    const next = value.experience.map((item, i) =>
      i === idx ? { ...item, ...patch } : item
    );
    onChange({ ...value, experience: next });
  };

  const addExperience = () => {
    onChange({
      ...value,
      experience: [
        {
          id: crypto.randomUUID(),
          company: "",
          role: "",
          location: "",
          startDate: "",
          endDate: "Present",
          bullets: [""],
        },
        ...value.experience,
      ],
    });
  };

  const removeExperience = (idx: number) => {
    onChange({
      ...value,
      experience: value.experience.filter((_, i) => i !== idx),
    });
  };

  const updateProject = (idx: number, patch: Partial<ProjectItem>) => {
    const next = value.projects.map((item, i) =>
      i === idx ? { ...item, ...patch } : item
    );
    onChange({ ...value, projects: next });
  };

  const addProject = () => {
    onChange({
      ...value,
      projects: [
        ...value.projects,
        {
          id: crypto.randomUUID(),
          name: "",
          description: "",
          technologies: [],
          url: "",
          bullets: [],
        },
      ],
    });
  };

  const removeProject = (idx: number) => {
    onChange({
      ...value,
      projects: value.projects.filter((_, i) => i !== idx),
    });
  };

  const updateEducation = (idx: number, patch: Partial<EducationItem>) => {
    const next = value.education.map((item, i) =>
      i === idx ? { ...item, ...patch } : item
    );
    onChange({ ...value, education: next });
  };

  const addEducation = () => {
    onChange({
      ...value,
      education: [
        ...value.education,
        {
          id: crypto.randomUUID(),
          institution: "",
          degree: "",
          field: "",
          startDate: "",
          endDate: "",
          details: "",
        },
      ],
    });
  };

  const removeEducation = (idx: number) => {
    onChange({
      ...value,
      education: value.education.filter((_, i) => i !== idx),
    });
  };

  const updateSkillGroup = (idx: number, patch: Partial<SkillGroup>) => {
    const next = value.skills.map((item, i) =>
      i === idx ? { ...item, ...patch } : item
    );
    onChange({ ...value, skills: next });
  };

  const addSkillGroup = () => {
    onChange({
      ...value,
      skills: [...value.skills, { category: "Skills", items: [] }],
    });
  };

  const removeSkillGroup = (idx: number) => {
    onChange({
      ...value,
      skills: value.skills.filter((_, i) => i !== idx),
    });
  };

  const inputCls = "ph-input px-3 py-1.5 text-sm";
  const labelCls = "block text-xs font-bold text-[#4B5563] mb-1";

  return (
    <div className="space-y-5">
      {/* Basics */}
      <section className="ph-card-soft p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-[#E4E4E7] pb-2">
          <h3 className="text-sm font-extrabold text-[#111827]">
            Contact & Summary
          </h3>
          <span className="font-mono-label text-[11px] text-[#6B7280]">
            basics
          </span>
        </div>

        <div
          className={`grid gap-3 ${
            compact
              ? "grid-cols-1 sm:grid-cols-2"
              : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3"
          }`}
        >
          <div>
            <label className={labelCls}>Full Name</label>
            <input
              type="text"
              value={value.basics.name}
              onChange={(e) => updateBasics({ name: e.target.value })}
              placeholder="Jane Doe"
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Headline / Target Title</label>
            <input
              type="text"
              value={value.basics.title}
              onChange={(e) => updateBasics({ title: e.target.value })}
              placeholder="Senior Software Engineer"
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Email</label>
            <input
              type="email"
              value={value.basics.email}
              onChange={(e) => updateBasics({ email: e.target.value })}
              placeholder="jane@example.com"
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Phone</label>
            <input
              type="text"
              value={value.basics.phone}
              onChange={(e) => updateBasics({ phone: e.target.value })}
              placeholder="(555) 123-4567"
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Location</label>
            <input
              type="text"
              value={value.basics.location}
              onChange={(e) => updateBasics({ location: e.target.value })}
              placeholder="Austin, TX"
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Links (comma-separated)</label>
            <input
              type="text"
              value={value.basics.links.join(", ")}
              onChange={(e) =>
                updateBasics({
                  links: e.target.value
                    .split(",")
                    .map((s) => s.trim())
                    .filter(Boolean),
                })
              }
              placeholder="github.com/janedoe, linkedin.com/in/janedoe"
              className={inputCls}
            />
          </div>
        </div>
        <div>
          <label className={labelCls}>Professional Summary</label>
          <textarea
            rows={3}
            value={value.basics.summary}
            onChange={(e) => updateBasics({ summary: e.target.value })}
            placeholder="Concise summary of what you build and where you shine..."
            className={inputCls}
          />
        </div>
      </section>

      {/* Experience */}
      <section className="ph-card-soft p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-[#E4E4E7] pb-2">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-extrabold text-[#111827]">Experience</h3>
            <span className="font-mono-label text-[11px] px-1.5 py-0.5 rounded bg-[#F4F4F5] border border-[#E4E4E7] text-[#4B5563]">
              {value.experience.length}
            </span>
          </div>
          <button
            type="button"
            onClick={addExperience}
            className="ph-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
          >
            <Plus className="w-3.5 h-3.5 text-[#0D9488]" />
            Add Role
          </button>
        </div>

        {value.experience.length === 0 ? (
          <p className="text-xs text-[#6B7280]">
            No roles yet. Upload or paste your resume above, or add a role manually.
          </p>
        ) : (
          <div className="space-y-4">
            {value.experience.map((exp, idx) => (
              <div
                key={exp.id || idx}
                className="rounded-lg border border-[#E4E4E7] bg-[#FAFAFA] p-3.5 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 flex-1">
                    <div>
                      <label className={labelCls}>Role / Title</label>
                      <input
                        type="text"
                        value={exp.role}
                        onChange={(e) =>
                          updateExperience(idx, { role: e.target.value })
                        }
                        placeholder="Software Engineer"
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Company</label>
                      <input
                        type="text"
                        value={exp.company}
                        onChange={(e) =>
                          updateExperience(idx, { company: e.target.value })
                        }
                        placeholder="Acme Corp"
                        className={inputCls}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className={labelCls}>Start Date</label>
                        <input
                          type="text"
                          value={exp.startDate}
                          onChange={(e) =>
                            updateExperience(idx, { startDate: e.target.value })
                          }
                          placeholder="Jan 2023"
                          className={inputCls}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>End Date</label>
                        <input
                          type="text"
                          value={exp.endDate}
                          onChange={(e) =>
                            updateExperience(idx, { endDate: e.target.value })
                          }
                          placeholder="Present"
                          className={inputCls}
                        />
                      </div>
                    </div>
                    <div>
                      <label className={labelCls}>Location</label>
                      <input
                        type="text"
                        value={exp.location}
                        onChange={(e) =>
                          updateExperience(idx, { location: e.target.value })
                        }
                        placeholder="Remote"
                        className={inputCls}
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeExperience(idx)}
                    className="p-1.5 rounded-md text-[#6B7280] hover:text-[#DC2626] hover:bg-[#FEF2F2]"
                    title="Remove role"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="text-xs font-semibold text-[#4B5563]">
                      Accomplishment Bullets (one per line)
                    </label>
                    <button
                      type="button"
                      disabled={
                        improvingKey !== null ||
                        exp.bullets.every((b) => !b.trim())
                      }
                      onClick={() =>
                        improveBullets(
                          `exp-${idx}`,
                          exp.bullets,
                          [exp.role, exp.company].filter(Boolean).join(" @ "),
                          (nextBullets) =>
                            updateExperience(idx, { bullets: nextBullets })
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-md border border-[#D4D4D8] bg-white px-2 py-0.5 text-[11px] font-semibold text-[#111827] hover:bg-[#F4F4F5] disabled:opacity-50"
                    >
                      {improvingKey === `exp-${idx}` ? (
                        <>
                          <Loader2 className="w-3 h-3 animate-spin text-[#0D9488]" />
                          Improving...
                        </>
                      ) : (
                        <>
                          <Sparkles className="w-3 h-3 text-[#0D9488]" />
                          Improve with AI
                        </>
                      )}
                    </button>
                  </div>
                  <textarea
                    rows={Math.max(3, exp.bullets.length + 1)}
                    value={arrayToLines(exp.bullets)}
                    onChange={(e) =>
                      updateExperience(idx, {
                        bullets: linesToArray(e.target.value),
                      })
                    }
                    placeholder="Led migration of billing pipeline, reducing latency by 42%..."
                    className={inputCls}
                  />
                  {improveTips[`exp-${idx}`] && (
                    <p className="mt-1 text-[11px] font-medium text-[#0F766E]">
                      {improveTips[`exp-${idx}`]}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Projects */}
      <section className="ph-card-soft p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-[#E4E4E7] pb-2">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-extrabold text-[#111827]">Projects</h3>
            <span className="font-mono-label text-[11px] px-1.5 py-0.5 rounded bg-[#F4F4F5] border border-[#E4E4E7] text-[#4B5563]">
              {value.projects.length}
            </span>
          </div>
          <button
            type="button"
            onClick={addProject}
            className="ph-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
          >
            <Plus className="w-3.5 h-3.5 text-[#0D9488]" />
            Add Project
          </button>
        </div>

        {value.projects.length > 0 && (
          <div className="space-y-3">
            {value.projects.map((proj, idx) => (
              <div
                key={proj.id || idx}
                className="rounded-lg border border-[#E4E4E7] bg-[#FAFAFA] p-3.5 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 flex-1">
                    <div>
                      <label className={labelCls}>Project Name</label>
                      <input
                        type="text"
                        value={proj.name}
                        onChange={(e) =>
                          updateProject(idx, { name: e.target.value })
                        }
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>
                        Technologies (comma-separated)
                      </label>
                      <input
                        type="text"
                        value={proj.technologies.join(", ")}
                        onChange={(e) =>
                          updateProject(idx, {
                            technologies: e.target.value
                              .split(",")
                              .map((s) => s.trim())
                              .filter(Boolean),
                          })
                        }
                        className={inputCls}
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeProject(idx)}
                    className="p-1.5 rounded-md text-[#6B7280] hover:text-[#DC2626] hover:bg-[#FEF2F2]"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                <div>
                  <label className={labelCls}>Description</label>
                  <input
                    type="text"
                    value={proj.description}
                    onChange={(e) =>
                      updateProject(idx, { description: e.target.value })
                    }
                    className={inputCls}
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="text-xs font-semibold text-[#4B5563]">
                      Bullets (one per line)
                    </label>
                    <button
                      type="button"
                      disabled={
                        improvingKey !== null ||
                        proj.bullets.every((b) => !b.trim())
                      }
                      onClick={() =>
                        improveBullets(
                          `proj-${idx}`,
                          proj.bullets,
                          proj.name,
                          (nextBullets) =>
                            updateProject(idx, { bullets: nextBullets })
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-md border border-[#D4D4D8] bg-white px-2 py-0.5 text-[11px] font-semibold text-[#111827] hover:bg-[#F4F4F5] disabled:opacity-50"
                    >
                      {improvingKey === `proj-${idx}` ? (
                        <>
                          <Loader2 className="w-3 h-3 animate-spin text-[#0D9488]" />
                          Improving...
                        </>
                      ) : (
                        <>
                          <Sparkles className="w-3 h-3 text-[#0D9488]" />
                          Improve with AI
                        </>
                      )}
                    </button>
                  </div>
                  <textarea
                    rows={2}
                    value={arrayToLines(proj.bullets)}
                    onChange={(e) =>
                      updateProject(idx, {
                        bullets: linesToArray(e.target.value),
                      })
                    }
                    className={inputCls}
                  />
                  {improveTips[`proj-${idx}`] && (
                    <p className="mt-1 text-[11px] font-medium text-[#0F766E]">
                      {improveTips[`proj-${idx}`]}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Education */}
      <section className="ph-card-soft p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-[#E4E4E7] pb-2">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-extrabold text-[#111827]">Education</h3>
            <span className="font-mono-label text-[11px] px-1.5 py-0.5 rounded bg-[#F4F4F5] border border-[#E4E4E7] text-[#4B5563]">
              {value.education.length}
            </span>
          </div>
          <button
            type="button"
            onClick={addEducation}
            className="ph-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
          >
            <Plus className="w-3.5 h-3.5 text-[#0D9488]" />
            Add Education
          </button>
        </div>

        {value.education.length > 0 && (
          <div className="space-y-3">
            {value.education.map((edu, idx) => (
              <div
                key={edu.id || idx}
                className="rounded-lg border border-[#E4E4E7] bg-[#FAFAFA] p-3.5 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 flex-1">
                    <div>
                      <label className={labelCls}>Institution</label>
                      <input
                        type="text"
                        value={edu.institution}
                        onChange={(e) =>
                          updateEducation(idx, { institution: e.target.value })
                        }
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Degree</label>
                      <input
                        type="text"
                        value={edu.degree}
                        onChange={(e) =>
                          updateEducation(idx, { degree: e.target.value })
                        }
                        placeholder="B.S."
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Field of Study</label>
                      <input
                        type="text"
                        value={edu.field}
                        onChange={(e) =>
                          updateEducation(idx, { field: e.target.value })
                        }
                        placeholder="Computer Science"
                        className={inputCls}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className={labelCls}>Start</label>
                        <input
                          type="text"
                          value={edu.startDate}
                          onChange={(e) =>
                            updateEducation(idx, { startDate: e.target.value })
                          }
                          className={inputCls}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>End</label>
                        <input
                          type="text"
                          value={edu.endDate}
                          onChange={(e) =>
                            updateEducation(idx, { endDate: e.target.value })
                          }
                          className={inputCls}
                        />
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeEducation(idx)}
                    className="p-1.5 rounded-md text-[#6B7280] hover:text-[#DC2626] hover:bg-[#FEF2F2]"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Skills */}
      <section className="ph-card-soft p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-[#E4E4E7] pb-2">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-extrabold text-[#111827]">Skills</h3>
            <span className="font-mono-label text-[11px] px-1.5 py-0.5 rounded bg-[#F4F4F5] border border-[#E4E4E7] text-[#4B5563]">
              {value.skills.length}
            </span>
          </div>
          <button
            type="button"
            onClick={addSkillGroup}
            className="ph-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
          >
            <Plus className="w-3.5 h-3.5 text-[#0D9488]" />
            Add Skill Group
          </button>
        </div>

        {value.skills.length > 0 && (
          <div className="space-y-2.5">
            {value.skills.map((group, idx) => (
              <div
                key={idx}
                className="space-y-2 rounded-lg border border-[#E4E4E7] bg-[#FAFAFA] p-3"
              >
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={group.category}
                    onChange={(e) =>
                      updateSkillGroup(idx, { category: e.target.value })
                    }
                    placeholder="Category (e.g. Languages)"
                    className="ph-input flex-1 px-2.5 py-1.5 text-sm font-semibold"
                  />
                  <button
                    type="button"
                    aria-label="Remove skill group"
                    onClick={() => removeSkillGroup(idx)}
                    className="p-1.5 rounded-md text-[#6B7280] hover:text-[#DC2626] hover:bg-[#FEF2F2] shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                <SkillTagInput
                  items={group.items}
                  onChange={(items) => updateSkillGroup(idx, { items })}
                />
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
