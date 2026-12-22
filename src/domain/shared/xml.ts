// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// Escaping for the generated .drawio XML.

const XML_ENTITIES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" };

/** Text safe inside an XML attribute value. */
export const escapeXml = (s: unknown): string => String(s ?? "").replace(/[&<>"']/g, c => XML_ENTITIES[c]);

/** Text of an `html=1` cell: draw.io reads the attribute as HTML too, so escape for both layers. */
export const htmlValue = (s: unknown): string => escapeXml(escapeXml(s));
