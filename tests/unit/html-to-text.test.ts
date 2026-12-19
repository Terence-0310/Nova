import { describe, expect, it } from "vitest";
import { htmlToText, snippetAround } from "@/lib/utils";

describe("htmlToText: đoạn trích tìm kiếm của bài dạng HTML", () => {
  it("bỏ thẻ, thuộc tính, script/style", () => {
    expect(htmlToText('<div class="tbl"><table><tr><td>Biến</td><td>Ý nghĩa</td></tr></table></div><script>x()</script>')).toBe("Biến Ý nghĩa");
  });
  it("giải mã thực thể tên và số", () => {
    expect(htmlToText("List&lt;T&gt; &amp; Map&#60;K,V&#62; &#x26; &nbsp;ok")).toBe("List<T> & Map<K,V> & ok");
  });
  it("giữ nguyên thực thể lạ, không làm hỏng chữ", () => {
    expect(htmlToText("a &foo; b")).toBe("a &foo; b");
  });
  it("đoạn trích không còn mã HTML", () => {
    const s = snippetAround(htmlToText("<p>Khai báo <code>biến</code> môi trường trong <b>.env</b></p>"), "bien");
    expect(s).not.toMatch(/[<>]/);
    expect(s).toContain("biến");
  });
});
