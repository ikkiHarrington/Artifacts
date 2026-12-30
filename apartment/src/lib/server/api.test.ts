// @vitest-environment node
import { isLocalRequest } from "./api";

const req = (method: string, headers: Record<string, string>) => new Request("http://127.0.0.1:3002/api/properties", { method, headers });

describe("isLocalRequest", () => {
  it("このアプリの画面からの呼び出しを通す", () => {
    expect(isLocalRequest(req("GET", { host: "127.0.0.1:3002" }))).toBe(true);
    expect(isLocalRequest(req("PUT", { host: "localhost:3002", origin: "http://localhost:3002" }))).toBe(true);
  });
  it("ほかのサイトからの呼び出しを断る", () => {
    expect(isLocalRequest(req("PUT", { host: "127.0.0.1:3002", origin: "https://evil.example" }))).toBe(false);
    expect(isLocalRequest(req("POST", { host: "127.0.0.1:3002" }))).toBe(false);
    expect(isLocalRequest(req("GET", { host: "127.0.0.1:3002", "sec-fetch-site": "cross-site" }))).toBe(false);
  });
  it("別の名前で自分の PC に向けた呼び出しを断る", () => {
    expect(isLocalRequest(req("GET", { host: "evil.example:3002" }))).toBe(false);
  });
});
