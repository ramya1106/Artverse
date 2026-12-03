// Checks from the outside how a private original and its public preview behave.
// Used by verify-protection.js and staging-test.js.
//
// ctx.http.get(url, headers)  reads a URL and gives { status, contentType, body }
// ctx.links                   the addresses to try for ONE original:
//   signed()    a link signed by this server, valid for a few minutes
//   expired()   a signed link that already ran out
//   forged()    a signed link whose signature was changed
//   direct()    the plain address of the file in the private bucket, no signature
//   viaPublic() the address the file would have on the public domain

import { sha256 } from "./lib.js";

const isImage = (res) => res.status === 200 && res.contentType.startsWith("image/") && res.body.length > 0;
const served = (res) => res.status === 200 || res.status === 206;

// Returns a list of problems, an empty list means all good.
// expectSha256 and expectBytes (optional) compare the file with the one that was uploaded. Without
// them only the first bytes of the original are read, which is enough to see that the link works.
export const checkProtection = async (ctx, { previewUrl, expectSha256, expectBytes, strict = false }) => {
  const problems = [];

  // 1. A link signed by us must give back the real file
  const full = !!(expectSha256 || expectBytes);
  const signed = await ctx.http.get(await ctx.links.signed(), full ? {} : { Range: "bytes=0-1023" });
  if (!served(signed)) problems.push(`the signed link gave status ${signed.status}`);
  else if (!signed.body.length) problems.push("the signed link gave an empty file");
  else {
    if (expectBytes && signed.body.length !== expectBytes) problems.push("the private copy has a different size than the original");
    if (expectSha256 && sha256(signed.body) !== expectSha256) problems.push("the private copy has a different checksum than the original");
  }

  // 2. Without a signature the private file must not be readable, neither directly nor through the public domain
  if (served(await ctx.http.get(ctx.links.direct()))) problems.push("the private file is PUBLIC, it can be opened without a signature");
  if (served(await ctx.http.get(ctx.links.viaPublic()))) problems.push("the private file can be opened through the public domain");

  // 3. The preview must load as an image
  if (previewUrl) {
    const preview = await ctx.http.get(previewUrl);
    if (!isImage(preview)) problems.push(`the preview did not load as an image (status ${preview.status})`);
  }

  // Extra checks: a link that ran out and a link with a changed signature must not work either
  if (strict) {
    if (served(await ctx.http.get(await ctx.links.expired()))) problems.push("an expired signed link still works");
    if (served(await ctx.http.get(await ctx.links.forged()))) problems.push("a link with a changed signature works");
  }
  return problems;
};
