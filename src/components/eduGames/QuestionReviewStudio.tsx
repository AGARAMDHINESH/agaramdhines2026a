import React, { useState } from "react";
import {
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import { EduGameQuestionItem } from "../../lib/eduGamesApi";

interface QuestionReviewStudioProps {
  title: string;
  description: string;
  subject: string;
  topic: string;
  educationLevel: string;
  items: EduGameQuestionItem[];
  compiling: boolean;
  onChangeMeta: (meta: {
    title?: string;
    description?: string;
    subject?: string;
    topic?: string;
    educationLevel?: string;
  }) => void;
  onChangeItems: (items: EduGameQuestionItem[]) => void;
  onBackToUpload: () => void;
  onApproveAndPreview: () => void;
  hasSourceMaterial: boolean;
  onRegenerate?: () => void;
  regenerating?: boolean;
}

const OPTION_LABELS = ["A", "B", "C", "D"];

export default function QuestionReviewStudio({
  title,
  description,
  subject,
  topic,
  educationLevel,
  items,
  compiling,
  onChangeMeta,
  onChangeItems,
  onBackToUpload,
  onApproveAndPreview,
  hasSourceMaterial,
  onRegenerate,
  regenerating = false,
}: QuestionReviewStudioProps) {
  const [expandedAdvanced, setExpandedAdvanced] = useState<Record<number, boolean>>({});

  const updateItem = (idx: number, patch: Partial<EduGameQuestionItem>) => {
    const next = items.map((item, i) => {
      if (i !== idx) return item;
      const merged = { ...item, ...patch };
      // Keep matchRight / scrambleWord synced automatically if user edits correct answer and they previously matched
      if (patch.options || patch.correctIndex !== undefined) {
        const prevCorrect = item.options[item.correctIndex] || "";
        const nextCorrect = merged.options[merged.correctIndex] || "";
        if (!item.matchRight || item.matchRight === prevCorrect) {
          merged.matchRight = nextCorrect;
        }
        if (!item.scrambleWord || item.scrambleWord === prevCorrect) {
          merged.scrambleWord = nextCorrect.replace(/[.,!?;:()[\]"']/g, "").slice(0, 32);
        }
      }
      if (patch.prompt !== undefined && (!item.matchLeft || item.matchLeft === item.prompt)) {
        merged.matchLeft = patch.prompt.slice(0, 120);
      }
      if (patch.prompt !== undefined && (!item.clue || item.clue === item.prompt)) {
        merged.clue = patch.prompt;
      }
      return merged;
    });
    onChangeItems(next);
  };

  const updateOption = (itemIdx: number, optIdx: number, value: string) => {
    const item = items[itemIdx];
    if (!item) return;
    const nextOpts = [...item.options];
    while (nextOpts.length < 4) nextOpts.push("");
    nextOpts[optIdx] = value;
    updateItem(itemIdx, { options: nextOpts });
  };

  const addNewQuestion = () => {
    const blank: EduGameQuestionItem = {
      prompt: "",
      options: ["", "", "", ""],
      correctIndex: 0,
      matchLeft: "",
      matchRight: "",
      scrambleWord: "",
      clue: "",
      explanation: "",
    };
    onChangeItems([...items, blank]);
  };

  const duplicateQuestion = (idx: number) => {
    const source = items[idx];
    if (!source || items.length >= 30) return;
    const clone: EduGameQuestionItem = {
      ...source,
      options: [...source.options],
    };
    const next = [...items];
    next.splice(idx + 1, 0, clone);
    onChangeItems(next);
  };

  const deleteQuestion = (idx: number) => {
    if (items.length <= 1) return;
    onChangeItems(items.filter((_, i) => i !== idx));
  };

  const moveQuestion = (idx: number, direction: -1 | 1) => {
    const target = idx + direction;
    if (target < 0 || target >= items.length) return;
    const next = [...items];
    const [moved] = next.splice(idx, 1);
    next.splice(target, 0, moved);
    onChangeItems(next);
  };

  const invalidIndices = items.reduce<number[]>((acc, item, i) => {
    const filledOpts = (item.options || []).filter((o) => String(o || "").trim().length > 0);
    const correctVal = String(item.options?.[item.correctIndex] || "").trim();
    if (!String(item.prompt || "").trim() || filledOpts.length < 2 || !correctVal) {
      acc.push(i);
    }
    return acc;
  }, []);

  const canApprove = items.length >= 1 && invalidIndices.length === 0 && !compiling && !regenerating;

  return (
    <div className="space-y-5">
      {/* Top Studio Header & Metadata Bar */}
      <div className="rounded-2xl bg-slate-900 text-white p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBackToUpload}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft size={14} /> Upload &amp; Settings
            </button>
            <div>
              <h3 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
                Step 2: Review, Edit &amp; Approve Questions
              </h3>
              <p className="text-xs text-slate-400">
                Verify accuracy, edit any question or option, add or remove items, then approve to launch the playable preview.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {hasSourceMaterial && onRegenerate && (
              <button
                type="button"
                disabled={regenerating || compiling}
                onClick={onRegenerate}
                className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-60 border border-slate-700 text-slate-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {regenerating ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <Sparkles size={14} className="text-amber-400" />
                )}
                {regenerating ? "Regenerating..." : "Regenerate Set"}
              </button>
            )}

            <button
              type="button"
              disabled={!canApprove}
              onClick={onApproveAndPreview}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
            >
              {compiling ? (
                <>
                  <Loader2 size={15} className="animate-spin" /> Building Game...
                </>
              ) : (
                <>
                  <CheckCircle2 size={15} /> Approve &amp; Preview ({items.length})
                </>
              )}
            </button>
          </div>
        </div>

        {/* Editable Game Title & Universal Curriculum Metadata */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-3 border-t border-slate-800">
          <div className="md:col-span-4">
            <label className="block text-[11px] font-semibold text-slate-400 mb-1">
              Game Title *
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => onChangeMeta({ title: e.target.value })}
              placeholder="Enter game title..."
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-sm font-bold outline-none focus:border-indigo-500"
            />
          </div>
          <div className="md:col-span-3">
            <label className="block text-[11px] font-semibold text-slate-400 mb-1">
              Subject (Any Subject)
            </label>
            <input
              type="text"
              value={subject}
              onChange={(e) => onChangeMeta({ subject: e.target.value })}
              placeholder="e.g. Science, Math, Tamil, History"
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-slate-100 text-sm outline-none focus:border-indigo-500"
            />
          </div>
          <div className="md:col-span-3">
            <label className="block text-[11px] font-semibold text-slate-400 mb-1">
              Topic / Lesson
            </label>
            <input
              type="text"
              value={topic}
              onChange={(e) => onChangeMeta({ topic: e.target.value })}
              placeholder="e.g. Photosynthesis, Algebra"
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-slate-100 text-sm outline-none focus:border-indigo-500"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-[11px] font-semibold text-slate-400 mb-1">
              Level / Grade
            </label>
            <input
              type="text"
              value={educationLevel}
              onChange={(e) => onChangeMeta({ educationLevel: e.target.value })}
              placeholder="e.g. Grade 08, A/L"
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-slate-100 text-sm outline-none focus:border-indigo-500"
            />
          </div>
          <div className="md:col-span-12">
            <label className="block text-[11px] font-semibold text-slate-400 mb-1">
              Short Description
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => onChangeMeta({ description: e.target.value })}
              placeholder="Brief overview shown to students..."
              className="w-full px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-700 text-slate-200 text-xs outline-none focus:border-indigo-500"
            />
          </div>
        </div>
      </div>

      {/* Validation Status & Quick Add Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3">
        <div className="flex items-center gap-2 text-xs font-semibold">
          {invalidIndices.length === 0 ? (
            <span className="text-emerald-700 inline-flex items-center gap-1.5">
              <CheckCircle2 size={15} /> All {items.length} questions are complete and ready for approval.
            </span>
          ) : (
            <span className="text-amber-700 inline-flex items-center gap-1.5">
              <AlertCircle size={15} />
              Please complete Question{invalidIndices.length > 1 ? "s" : ""}{" "}
              {invalidIndices.map((i) => `#${i + 1}`).join(", ")} (requires prompt, at least 2 options, and a non-empty correct answer).
            </span>
          )}
        </div>

        <button
          type="button"
          disabled={items.length >= 30}
          onClick={addNewQuestion}
          className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Plus size={14} /> Add Question ({items.length}/30)
        </button>
      </div>

      {/* Question Cards List */}
      <div className="space-y-4">
        {items.map((item, idx) => {
          const isInvalid = invalidIndices.includes(idx);
          const isAdvOpen = !!expandedAdvanced[idx];
          const opts = [...(item.options || [])];
          while (opts.length < 4) opts.push("");

          return (
            <div
              key={idx}
              className={`rounded-2xl border bg-white p-4 sm:p-5 space-y-4 transition-colors ${
                isInvalid ? "border-amber-400 ring-1 ring-amber-200" : "border-slate-200"
              }`}
            >
              {/* Card Header */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span
                    className={`w-7 h-7 rounded-lg text-xs font-extrabold flex items-center justify-center tabular-nums ${
                      isInvalid
                        ? "bg-amber-100 text-amber-800"
                        : "bg-indigo-600 text-white"
                    }`}
                  >
                    {idx + 1}
                  </span>
                  <span className="text-xs font-bold text-slate-700">
                    Question #{idx + 1}
                  </span>
                  {isInvalid && (
                    <span className="text-[11px] font-bold text-amber-700">
                      · Incomplete
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveQuestion(idx, -1)}
                    className="p-1.5 rounded-lg hover:bg-slate-100 disabled:opacity-30 text-slate-600 cursor-pointer"
                    title="Move Up"
                  >
                    <ArrowUp size={15} />
                  </button>
                  <button
                    type="button"
                    disabled={idx === items.length - 1}
                    onClick={() => moveQuestion(idx, 1)}
                    className="p-1.5 rounded-lg hover:bg-slate-100 disabled:opacity-30 text-slate-600 cursor-pointer"
                    title="Move Down"
                  >
                    <ArrowDown size={15} />
                  </button>
                  <button
                    type="button"
                    disabled={items.length >= 30}
                    onClick={() => duplicateQuestion(idx)}
                    className="p-1.5 rounded-lg hover:bg-slate-100 disabled:opacity-30 text-slate-600 cursor-pointer"
                    title="Duplicate Question"
                  >
                    <Copy size={15} />
                  </button>
                  <button
                    type="button"
                    disabled={items.length <= 1}
                    onClick={() => deleteQuestion(idx)}
                    className="p-1.5 rounded-lg hover:bg-rose-50 disabled:opacity-30 text-rose-600 cursor-pointer"
                    title="Delete Question"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>

              {/* Prompt Input */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Question Prompt *
                </label>
                <textarea
                  rows={2}
                  value={item.prompt}
                  onChange={(e) => updateItem(idx, { prompt: e.target.value })}
                  placeholder="Enter the educational question..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-indigo-500 resize-y"
                />
              </div>

              {/* 4 Answer Options with Correct Answer Selector */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700">
                    Answer Options (Click the letter badge to mark the correct answer)
                  </label>
                  <span className="text-[11px] font-bold text-emerald-700">
                    Correct: Option {OPTION_LABELS[item.correctIndex] || "A"}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {opts.slice(0, 4).map((optVal, optIdx) => {
                    const isCorrect = item.correctIndex === optIdx;
                    return (
                      <div
                        key={optIdx}
                        className={`flex items-center gap-2 rounded-xl border p-1.5 transition-colors ${
                          isCorrect
                            ? "border-emerald-500 bg-emerald-50/70"
                            : "border-slate-200 bg-slate-50/50"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => updateItem(idx, { correctIndex: optIdx })}
                          className={`w-8 h-8 rounded-lg text-xs font-extrabold shrink-0 flex items-center justify-center transition-colors cursor-pointer ${
                            isCorrect
                              ? "bg-emerald-600 text-white shadow-xs"
                              : "bg-white border border-slate-300 text-slate-600 hover:border-emerald-400"
                          }`}
                          title={isCorrect ? "Marked as Correct Answer" : "Mark as Correct Answer"}
                        >
                          {OPTION_LABELS[optIdx]}
                        </button>
                        <input
                          type="text"
                          value={optVal}
                          onChange={(e) => updateOption(idx, optIdx, e.target.value)}
                          placeholder={`Option ${OPTION_LABELS[optIdx]}...`}
                          className="flex-1 min-w-0 bg-transparent px-1.5 py-1 text-sm text-slate-900 outline-none"
                        />
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Optional Collapsible Advanced Fields */}
              <div className="pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() =>
                    setExpandedAdvanced((prev) => ({ ...prev, [idx]: !prev[idx] }))
                  }
                  className="text-xs font-bold text-slate-600 hover:text-indigo-700 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {isAdvOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                  Extra Game Fields (Explanation · Clue · Match Pair · Scramble Word)
                </button>

                {isAdvOpen && (
                  <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 rounded-xl p-3.5 border border-slate-200">
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        Learning Explanation (shown after answering)
                      </label>
                      <input
                        type="text"
                        value={item.explanation || ""}
                        onChange={(e) => updateItem(idx, { explanation: e.target.value })}
                        placeholder="Short explanation reinforcing the right answer..."
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        Puzzle Match — Left Card
                      </label>
                      <input
                        type="text"
                        value={item.matchLeft || ""}
                        onChange={(e) => updateItem(idx, { matchLeft: e.target.value })}
                        placeholder="Term or short question..."
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        Puzzle Match — Right Card
                      </label>
                      <input
                        type="text"
                        value={item.matchRight || ""}
                        onChange={(e) => updateItem(idx, { matchRight: e.target.value })}
                        placeholder="Matching answer..."
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        Word Scramble / Builder Target Word
                      </label>
                      <input
                        type="text"
                        value={item.scrambleWord || ""}
                        onChange={(e) => updateItem(idx, { scrambleWord: e.target.value })}
                        placeholder="Key vocabulary word..."
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        Hint / Clue
                      </label>
                      <input
                        type="text"
                        value={item.clue || ""}
                        onChange={(e) => updateItem(idx, { clue: e.target.value })}
                        placeholder="Helpful hint for students..."
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Bottom Convenience Add + Approve Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
        <button
          type="button"
          disabled={items.length >= 30}
          onClick={addNewQuestion}
          className="px-4 py-2.5 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 disabled:opacity-50 text-indigo-700 text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Plus size={15} /> Add Another Question
        </button>

        <button
          type="button"
          disabled={!canApprove}
          onClick={onApproveAndPreview}
          className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 shadow-md cursor-pointer"
        >
          {compiling ? (
            <>
              <Loader2 size={16} className="animate-spin" /> Compiling Approved Questions...
            </>
          ) : (
            <>
              <CheckCircle2 size={16} /> Approve All {items.length} Questions &amp; Open Preview
            </>
          )}
        </button>
      </div>
    </div>
  );
}
