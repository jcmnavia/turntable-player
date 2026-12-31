import {CircleGeometry, InstancedMesh, Matrix4, Quaternion, Vector3} from 'three/webgpu';
import {FORMATS} from '../../sim/constants';
import {specks} from '../../sim/dust';
import type {RecordFormat} from '../../sim/types';
import type {BuildContext} from '../types';

const COUNT = 520;

/** Dust on the upper face of a record: specks that thin out as the record is brushed. */
export class DustSpecks {
  readonly mesh: InstancedMesh;
  private readonly spots: {matrix: Matrix4; rank: number}[];
  private shown = -1;

  constructor(ctx: BuildContext, recordId: string, side: number, format: RecordFormat) {
    const spec = FORMATS[format];
    const geometry = new CircleGeometry(0.00034, 5).rotateX(-Math.PI / 2);
    const tagged = ctx.part(geometry, 'paper', {color: '#8e8a82'});
    this.mesh = new InstancedMesh(geometry, tagged.material, COUNT);
    this.mesh.userData.part = tagged.userData.part;
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = false;
    this.mesh.name = 'dust';
    this.mesh.position.y = spec.thickness + 0.00012;

    const upright = new Quaternion();
    const scale = new Vector3();
    this.spots = specks(`${recordId}:${side}`, COUNT).map(({r, a, rank}) => {
      const radius = spec.labelRadius + r * (spec.outerRadius - 0.002 - spec.labelRadius);
      const size = 0.6 + rank * 1.1;
      scale.set(size, 1, size * (0.5 + ((rank * 7) % 1)));
      upright.setFromAxisAngle(new Vector3(0, 1, 0), a * 3);
      const matrix = new Matrix4().compose(
        new Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius),
        upright,
        scale,
      );
      return {matrix, rank};
    });
    this.setLevel(0);
  }

  /** Shows the specks a record with this much dust (0..1) has. */
  setLevel(dust: number): void {
    const level = Math.round(dust * 200) / 200;
    if (level === this.shown) return;
    this.shown = level;
    const hidden = new Matrix4().makeScale(0, 0, 0);
    this.spots.forEach((spot, index) => {
      this.mesh.setMatrixAt(index, spot.rank < level ? spot.matrix : hidden);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
