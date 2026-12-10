import * as THREE from "three";

/** Kırmızı parlak nokta dokusu (bir kez üretilir) */
function dotTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d");
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(255,240,235,1)");
  grad.addColorStop(0.12, "rgba(255,60,45,1)");
  grad.addColorStop(0.3, "rgba(240,0,0,0.95)");
  grad.addColorStop(0.55, "rgba(255,0,0,0.35)");
  grad.addColorStop(1, "rgba(255,0,0,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const _ndc = new THREE.Vector3();

function dotSprite(tex) {
  const s = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      sizeAttenuation: false,
      fog: false,
    }),
  );
  s.renderOrder = 999;
  s.frustumCulled = false;
  s.visible = false;
  return s;
}

/**
 * Bazuka lazer noktası (Half-Life RPG): bakılan yüzeyde titreyen kırmızı nokta.
 * Ekranda uzaklıktan bağımsız sabit boyda görünür; sadece lazeri tutan oyuncu görür.
 *
 * Silah modeli (viewmodel) ayrı bir sahnede, derinlik temizlenerek dünyanın ÜSTÜNE çizilir. Nokta sadece
 * dünya sahnesinde olsaydı, ateşten sonra geri tepen / doldurulan bazuka ekranın ortasını kapatınca
 * nokta kesilirdi. Bu yüzden silah görünürken nokta silah sahnesinde, silahın da önünde çizilir:
 * dünya noktası ana kamerayla ekrana izdüşürülür, silah kamerasında aynı ekran noktasına konur.
 */
export class LaserDot {
  constructor(scene, weapon) {
    const tex = dotTexture();
    this.world = dotSprite(tex);
    this.view = dotSprite(tex);
    this.weapon = weapon;
    scene.add(this.world);
    weapon.scene.add(this.view);
  }

  /** p: dünyadaki nokta (Vector3), camera: ana kamera (bu karenin konumuyla) */
  show(p, now, camera) {
    const k = 0.05 * (0.85 + 0.15 * Math.sin(now * 0.05) + Math.random() * 0.08);
    const onView = this.weapon.visible;
    const s = onView ? this.view : this.world;
    const other = onView ? this.world : this.view;
    other.visible = false;
    if (onView) {
      _ndc.copy(p).project(camera);
      if (_ndc.z > 1) {
        s.visible = false; // nokta kameranın arkasında (olmaz ama)
        return;
      }
      // Silah kamerasında aynı ekran noktası, silah modellerinden önde (0.1 m)
      _ndc.z = 0.5;
      _ndc.unproject(this.weapon.camera).normalize().multiplyScalar(0.1);
      s.position.copy(_ndc);
    } else s.position.copy(p);
    s.scale.set(k, k, 1);
    s.visible = true;
  }

  hide() {
    this.world.visible = false;
    this.view.visible = false;
  }
}
