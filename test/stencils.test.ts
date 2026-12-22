// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// Every shape name the catalog offers is drawn by an existing draw.io stencil
// (a missing one renders as an empty box). Launch Wizard and PyTorch on AWS
// have none and are not offered.
import { describe, it, expect } from 'vitest';
import { stencilOf } from '#domain/providers/aws/stencils.ts';
import { SHAPE_ICONS } from '#domain/providers/aws/service-icons.ts';
import { DRAWIO_SHAPES, shapeForService } from '#domain/providers/aws/shapes.ts';
import { generateDrawio } from '#domain/architecture/drawio-xml.ts';

describe('aws4 stencils', () => {
  it('list_shapes and every service alias name a drawable stencil', () => {
    const names = [...Object.values(DRAWIO_SHAPES).flat(), ...Object.keys(SHAPE_ICONS)];
    expect(names.filter(n => !stencilOf(n))).toEqual([]);
  });

  it('draws SQS and SNS with their real stencils', () => {
    expect(stencilOf(shapeForService('Amazon SQS'))).toBe('sqs');
    const xml = generateDrawio('t', '', [
      { id: 'q', service: 'Amazon SQS', shape: 'simple_queue_service', category: 'integration', x: 0, y: 0 },
      { id: 'n', service: 'Amazon SNS', shape: 'simple_notification_service', category: 'integration', x: 100, y: 0 },
    ], [], []);
    expect(xml).toContain('resIcon=mxgraph.aws4.sqs;');
    expect(xml).toContain('resIcon=mxgraph.aws4.sns;');
  });

  it('has no stencil for a made-up name', () => {
    expect(stencilOf('not_a_service')).toBeUndefined();
  });
});
