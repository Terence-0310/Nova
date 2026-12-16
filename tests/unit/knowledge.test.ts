import { describe, expect, it } from "vitest";
import { checkGraph, findPrerequisiteCycle, learningPath, prerequisitesOf, skillGaps } from "../../knowledge/lib/graph";
import { canonicalUrl, loadAll, normalizeText, similarity } from "../../knowledge/lib/io";
import { validateAssessment, validateClaim, validateSource, validateEvidence, type Assessment, type Relationship, type SourceRecord, type EvidenceRecord, type KnowledgeClaim } from "../../knowledge/lib/schema";
import { checkEvidence, deriveVerification } from "../../knowledge/scripts/verify-evidence";
import { advance, runGate } from "../../knowledge/scripts/quality-gate";
import { parseRobots } from "../../knowledge/scripts/fetch-sources";
import { checkAnswerKey, parseExpected, parseOption, sameTable } from "../../knowledge/lib/answer-key";

const rel = (from: string, to: string, type: Relationship["type"] = "REQUIRES", id = `REL-${Math.random().toString().slice(2, 6)}`): Relationship =>
  ({ rel_id: id, from_id: from, to_id: to, type, rationale_vi: "lý do", review_status: "DRAFT" });

describe("knowledge graph", () => {
  const rels = [rel("C", "B"), rel("B", "A"), rel("D", "A"), rel("C", "D"), rel("E", "C", "RELATED_TO"), rel("C", "E", "RELATED_TO")];

  it("lộ trình là thứ tự tô-pô: nền tảng trước, mục tiêu cuối", () => {
    const p = learningPath("C", rels);
    expect(p).toEqual(["A", "B", "D", "C"]);
    expect(p.indexOf("A")).toBeLessThan(p.indexOf("B"));
  });
  it("bỏ kiến thức đã vững khỏi lộ trình; skillGaps trả phần còn thiếu", () => {
    expect(learningPath("C", rels, new Set(["A", "B"]))).toEqual(["D", "C"]);
    expect(skillGaps("C", rels, new Set(["A"]))).toEqual(["B", "D"]);
    expect([...prerequisitesOf("C", rels)].sort()).toEqual(["A", "B", "D"]);
  });
  it("nền tảng của kiến thức đã vững không bị tính là khoảng trống (hồi quy)", () => {
    expect(skillGaps("C", rels, new Set(["B", "D"]))).toEqual([]);
    expect(learningPath("C", rels, new Set(["B", "D"]))).toEqual(["C"]);
    expect(skillGaps("C", rels, new Set(["B"]))).toEqual(["A", "D"]); // A vẫn cần vì D chưa vững
  });
  it("chu trình ở quan hệ không phải REQUIRES được phép; chu trình REQUIRES bị phát hiện", () => {
    expect(findPrerequisiteCycle(rels)).toBeNull();
    const cyc = [...rels, rel("A", "C")];
    expect(findPrerequisiteCycle(cyc)).not.toBeNull();
    expect(() => learningPath("C", cyc)).toThrow();
  });
  it("checkGraph bắt tự tham chiếu, cạnh trùng, node không tồn tại", () => {
    const issues = checkGraph([rel("A", "A", "REQUIRES", "REL-0001"), rel("B", "A", "REQUIRES", "REL-0002"), rel("B", "A", "REQUIRES", "REL-0003"), rel("B", "Z", "RELATED_TO", "REL-0004")], new Set(["A", "B"]));
    const msgs = issues.map((i) => i.message).join("\n");
    expect(msgs).toMatch(/tự tham chiếu/);
    expect(msgs).toMatch(/cạnh trùng/);
    expect(msgs).toMatch(/không tồn tại: Z/);
  });
});

describe("chuẩn hóa & so trùng", () => {
  it("normalizeText gộp khoảng trắng và bỏ khoảng trắng trước dấu câu do HTML tách", () => {
    expect(normalizeText("ROLLBACK  instead of COMMIT ,\n and")).toBe("rollback instead of commit, and");
  });
  it("canonicalUrl bỏ fragment, tham số theo dõi và '/' cuối", () => {
    expect(canonicalUrl("https://Example.org/docs/a/?utm_source=x#sec")).toBe("https://example.org/docs/a");
  });
  it("similarity nhận ra câu gần trùng, phân biệt câu khác", () => {
    expect(similarity("Transaction là gì trong SQL?", "Transaction là gì trong SQL ?")).toBeGreaterThan(0.9);
    expect(similarity("Isolation level mặc định", "Khóa chính định danh hàng")).toBeLessThan(0.2);
  });
  it("parseRobots chọn đúng nhóm User-agent", () => {
    const txt = "User-agent: *\nDisallow: /private\n\nUser-agent: NovaKnowledgePipeline\nDisallow: /nova-only\n";
    expect(parseRobots(txt, "NovaKnowledgePipeline/0.1")).toEqual(["/nova-only"]);
    expect(parseRobots(txt, "OtherBot/1.0")).toEqual(["/private"]);
  });
});

const baseQ: Assessment = {
  question_id: "Q-SQLTXN-9999", ku_ids: ["KU-SQL-TXN-001"], lo_id: "LO-SQL-TXN-001-01", question_type: "MULTIPLE_CHOICE", difficulty: "FOUNDATION",
  prompt_vi: "?", code: null, options: ["A", "B", "C"], correct_answer: 1, explanation_vi: "vì", common_mistakes: [], expected_output: null,
  test_case_ids: [], evidence_ids: ["EV-0001"], applicable_version: null, review_status: "DRAFT",
};

describe("validator câu hỏi", () => {
  it("câu hợp lệ không có lỗi", () => expect(validateAssessment(baseQ)).toEqual([]));
  it("đáp án ngoài phạm vi lựa chọn bị chặn", () => expect(validateAssessment({ ...baseQ, correct_answer: 5 }).some((i) => i.field === "correct_answer")).toBe(true));
  it("lựa chọn trùng nhau (khác hoa thường/khoảng trắng) bị chặn", () => expect(validateAssessment({ ...baseQ, options: ["Đúng", " đúng ", "Sai"] }).some((i) => /trùng/.test(i.message))).toBe(true));
  it("câu không có bằng chứng lẫn test bị chặn", () => expect(validateAssessment({ ...baseQ, evidence_ids: [] }).some((i) => i.field === "evidence_ids")).toBe(true));
  it("MULTIPLE_SELECT cần mảng index không trùng", () => {
    expect(validateAssessment({ ...baseQ, question_type: "MULTIPLE_SELECT", correct_answer: [0, 0] }).length).toBeGreaterThan(0);
    expect(validateAssessment({ ...baseQ, question_type: "MULTIPLE_SELECT", correct_answer: [0, 2] })).toEqual([]);
  });
});

describe("đối chiếu bộ đáp án PREDICT_OUTPUT", () => {
  const opts = ["A1|10, A2|12, A3|NULL", "A1|10, A2|24, A3|NULL", "Lỗi cú pháp"];
  const expected = "A1|10\nA2|12\nA3|";
  it("ô rỗng của output tương ứng NULL trong lựa chọn; 'và' cũng là dấu tách hàng", () => {
    expect(sameTable(parseOption("Alice|500.00 và Bob|100.00"), parseExpected("Alice|500.00\nBob|100.00"))).toBe(true);
    expect(checkAnswerKey(opts, 0, expected)).toEqual({ status: "OK" });
  });
  it("đáp án đánh dấu sai bị phát hiện", () => expect(checkAnswerKey(opts, 1, expected)).toEqual({ status: "WRONG_KEY", matching: [0] }));
  it("thứ tự hàng là một phần của đáp án", () => expect(checkAnswerKey(["A2|12, A1|10"], 0, "A1|10\nA2|12").status).toBe("UNCHECKABLE"));
  it("hai lựa chọn cùng khớp output là câu mơ hồ", () => expect(checkAnswerKey(["7|12", "7 | 12", "12|7"], 0, "7|12").status).toBe("AMBIGUOUS"));
  it("dấu phẩy trong ngoặc không tách hàng", () => expect(parseOption("Tẩy, Bút (Thước, Vở bị loại)").length).toBe(2));
  it("gate chặn câu có bộ đáp án sai", () => {
    const d = loadAll();
    const q = d.assessments.find((x) => x.question_type === "PREDICT_OUTPUT" && x.expected_output && typeof x.correct_answer === "number" && x.options.length)!;
    const wrong = { ...q, correct_answer: ((q.correct_answer as number) + 1) % q.options.length };
    const { issues } = runGate({ ...d, assessments: d.assessments.map((x) => (x.question_id === q.question_id ? wrong : x)) });
    expect(issues.some((i) => i.id === q.question_id && i.field === "correct_answer" && i.severity === "ERROR")).toBe(true);
  });
});

describe("không được tự tạo xác minh", () => {
  const claim: KnowledgeClaim = { claim_id: "CL-SQL-TXN-001-99", ku_id: "KU-SQL-TXN-001", statement_vi: "x", statement_en: "x", scope: "PostgreSQL 18", verification: ["HUMAN_REVIEWED"], evidence_ids: [], test_case_ids: [], importance: "STANDARD", notes: null };
  it("claim tự ghi HUMAN_REVIEWED bị từ chối", () => expect(validateClaim(claim).some((i) => i.field === "verification")).toBe(true));
  it("evidence tự ghi HUMAN_EXPERT bị từ chối", () => {
    const e = { evidence_id: "EV-9999", claim_id: "CL-SQL-TXN-001-99", source_id: "SRC-X-Y", document_section: null, chapter: null, heading: null, page_number: null, anchor_url: "https://x.org/a", excerpt: "abc", evidence_summary_vi: "x", applicable_version: null, snapshot_hash: null, verification_method: "m", verification_result: "SUPPORTS", verified_at: new Date().toISOString(), reviewer_type: "HUMAN_EXPERT" } as EvidenceRecord;
    expect(validateEvidence(e).some((i) => i.field === "reviewer_type")).toBe(true);
  });
  it("quality gate không bao giờ ghi đè quyết định của người", () => {
    expect(advance("APPROVED", "DRAFT")).toBe("APPROVED");
    expect(advance("REJECTED", "PENDING_REVIEW")).toBe("REJECTED");
    expect(advance("PENDING_REVIEW", "DRAFT")).toBe("DRAFT"); // gate tự động trượt → hạ lại
  });
});

const src = (id: string, publisher: string, over: Partial<SourceRecord> = {}): SourceRecord => ({
  source_id: id, canonical_url: `https://${publisher.toLowerCase()}.org/doc`, publisher, author: null, title: "t", source_type: "OFFICIAL_DOCS", publication_date: null, edition: null, version: null,
  language: "en", isbn: null, doi: null, source_authority: "A_PRIMARY", access_status: "ACCESSIBLE", retrieved_at: null, last_verified_at: null, content_hash: "h1",
  license: { license_type: "x", license_url: null, category: "COMMERCIAL_REUSE_ALLOWED", commercial_use_allowed: true, redistribution_allowed: true, derivative_use_allowed: true, attribution_required: false, raw_storage_allowed: true, evidence: "x" },
  license_source_id: null, human_review_required: true, fetch_allowed: true, related_domains: [], related_topics: [], verification_notes: null, ...over,
});

describe("giấy phép & bằng chứng", () => {
  it("UNKNOWN_LICENSE không được đánh dấu cho phép thương mại", () => {
    const s = src("SRC-A-B", "A", { license: { ...src("SRC-A-B", "A").license, category: "UNKNOWN_LICENSE", commercial_use_allowed: true } });
    expect(validateSource(s).some((i) => /chưa rõ/.test(i.message))).toBe(true);
  });
  it("đánh dấu đã đọc mà không có content_hash bị chặn", () => {
    expect(validateSource(src("SRC-A-B", "A", { access_status: "EVIDENCE_EXTRACTED", content_hash: null })).some((i) => i.field === "access_status")).toBe(true);
  });
  const ev = (id: string, sid: string, excerpt: string): EvidenceRecord => ({ evidence_id: id, claim_id: "CL-SQL-TXN-001-01", source_id: sid, document_section: null, chapter: null, heading: null, page_number: null, anchor_url: `https://${sid === "SRC-A-B" ? "a" : sid === "SRC-A-C" ? "a" : "b"}.org/doc`, excerpt, evidence_summary_vi: "x", applicable_version: null, snapshot_hash: null, verification_method: "m", verification_result: "SUPPORTS", verified_at: new Date().toISOString(), reviewer_type: "AI_AGENT" });
  const text = "A transaction bundles multiple steps into a single, all-or-nothing operation.";
  it("trích đoạn có thật thì khớp; trích đoạn bịa thì bị phát hiện", () => {
    const s = src("SRC-A-B", "A");
    expect(checkEvidence(ev("EV-0001", "SRC-A-B", "bundles multiple steps into a single"), s, text).ok).toBe(true);
    expect(checkEvidence(ev("EV-0002", "SRC-A-B", "transactions are always faster"), s, text).ok).toBe(false);
    expect(checkEvidence(ev("EV-0003", "SRC-A-B", "bundles"), { ...s, content_hash: null }, text).ok).toBe(false);
  });
  it("nhiều trang của CÙNG nhà xuất bản không tính là nhiều nguồn độc lập", () => {
    const sources = new Map([["SRC-A-B", src("SRC-A-B", "A")], ["SRC-A-C", src("SRC-A-C", "A")], ["SRC-B-D", src("SRC-B-D", "B")]]);
    const c = { claim_id: "CL-SQL-TXN-001-01", verification: ["UNVERIFIED"], test_case_ids: ["TC-0001"] } as KnowledgeClaim;
    const same = [ev("EV-0001", "SRC-A-B", "x"), ev("EV-0002", "SRC-A-C", "y")];
    expect(deriveVerification(c, same, sources, new Set(["EV-0001", "EV-0002"]), new Set())).toEqual(["PRIMARY_SOURCE_SUPPORTED"]);
    const indep = [ev("EV-0001", "SRC-A-B", "x"), ev("EV-0004", "SRC-B-D", "y")];
    expect(deriveVerification(c, indep, sources, new Set(["EV-0001", "EV-0004"]), new Set(["TC-0001"]))).toEqual(["PRIMARY_SOURCE_SUPPORTED", "MULTIPLE_SOURCES_SUPPORTED", "TECHNICALLY_TESTED"]);
    expect(deriveVerification(c, same, sources, new Set(), new Set())).toEqual(["UNVERIFIED"]); // evidence chưa khớp snapshot không được tính
  });
});

describe("dataset thật trong knowledge/", () => {
  const d = loadAll();
  const { issues } = runGate(d);
  it("qua quality gate không lỗi", () => expect(issues.filter((i) => i.severity === "ERROR")).toEqual([]));
  it("không có bản ghi nào tự nhận đã được người duyệt/xuất bản", () => {
    for (const r of [...d.units, ...d.assessments, ...d.exercises]) expect(["APPROVED", "PUBLISHED"]).not.toContain(r.review_status);
    for (const c of d.claims) expect(c.verification).not.toContain("HUMAN_REVIEWED");
  });
  it("mọi claim có ít nhất một bằng chứng đã khớp snapshot", () => {
    const ok = new Set(d.evidence.filter((e) => e.snapshot_hash).map((e) => e.evidence_id));
    for (const c of d.claims) expect(c.evidence_ids.some((e) => ok.has(e))).toBe(true);
  });
  it("mọi test case được tham chiếu đều đã chạy và PASS", () => {
    const res = new Map(d.techResults.map((r) => [r.test_case_id, r.result]));
    const used = new Set([...d.claims.flatMap((c) => c.test_case_ids), ...d.assessments.flatMap((q) => q.test_case_ids), ...d.exercises.flatMap((x) => x.test_case_ids)]);
    for (const t of used) expect(res.get(t), t).toBe("PASS");
  });
});
