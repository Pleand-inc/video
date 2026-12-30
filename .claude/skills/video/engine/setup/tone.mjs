#!/usr/bin/env node
import fs from "node:fs";
import zlib from "node:zlib";
import { command, Stop } from "../base.mjs";

const USAGE = `Give every sequence of a closed project the colour settings of the editor's sequences.

usage: tone.mjs <project>

Sequences made from an XML file come without automatic tone mapping, and HDR clips of the second camera then turn white.
All 20 sequences of the editor's project hold these values. Use it only on a project the harness has just made.`;

const SETTINGS = {
  ColorManagementSettings: '{"autoToneMapEnabled":true,"enableLogColorManagement":2,"graphicsWhiteLuminance":203,"lutInterpolationMethod":1}',
  AutoInputGamutCompressionEnabled: "true",
  ToneMappingDesaturation: "0.5",
  IsGraphicsWhiteSameAsProject: "false",
  IsColorAwareEffectsEnabledSameAsProject: "false",
};
const OUTPUT = '{"baseColorProfile":{"colorProfileData":"AQAAAGQAAAA=","colorProfileName":"BT.709,8-bit,Display-Referred"},"baseProfileType":1,"colorSpaceMetadata":{"peakLuminance":100}}';
const line = (tag, value) => `\t\t<${tag}>${value}</${tag}>\n`;

// Returns the number of sequences.
export function giveTone(file) {
  let count = 0;
  const xml = zlib.gunzipSync(fs.readFileSync(file)).toString("utf8").replace(/<VideoTrackGroup ObjectID=[\s\S]*?<\/VideoTrackGroup>/g, block => {
    for (const tag of [...Object.keys(SETTINGS), "EnablePT", "OutputColorSpace"]) block = block.replace(new RegExp(`[ \\t]*<${tag}>[^<]*</${tag}>\\r?\\n?`, "g"), "");
    if (!/[ \t]*<FrameRect>[^<]*<\/FrameRect>\r?\n?/.test(block)) throw new Stop("a sequence without a picture size: nothing was changed");
    count++;
    return block.replace(/[ \t]*<FrameRect>[^<]*<\/FrameRect>\r?\n?/, size => Object.entries(SETTINGS).map(s => line(...s)).join("") + size + line("OutputColorSpace", OUTPUT));
  });
  if (!count) throw new Stop("no sequence found: nothing was changed");
  fs.writeFileSync(`${file}.part`, zlib.gzipSync(xml));
  fs.renameSync(`${file}.part`, file);
  return count;
}

await command(import.meta, args => {
  if (args.length !== 1) throw new Stop(USAGE);
  console.log(`colour settings given to ${giveTone(args[0])} sequences`);
});
