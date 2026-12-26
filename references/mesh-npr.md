# 路线 D · 程序化 Mesh 与非真实感渲染（NPR）

适用于有明确参考机位的微缩场景。目标是先对齐主体、遮挡和明暗分布，再保留可转动的真实几何。若镜头持续大幅绕行、必须任意旋转太阳并重算阴影，优先评估 [路线 A](./pixel-pbr-architecture.md) 的灯光和材质，或给 D 单独接入阴影贴图。需要烘焙全局光照或点彩颗粒时看 [路线 B、C](./cycles-surfel-and-3dgs.md)。

## 先运行最小场景

在本仓库根目录执行以下命令。

```sh
python -m http.server 8000 --bind 127.0.0.1 --directory templates/mesh-npr
```

打开 [信号机示例](http://127.0.0.1:8000/?pause=1)。拖动旋转，滚轮缩放，双击复位，空格播放或暂停，P 切换遮蔽、光晕与调色。删除 `?pause=1` 可自动播放，系统偏好减少动态效果时默认暂停。

[页面](../templates/mesh-npr/index.html) 用 import map 从 jsDelivr 加载 Three.js 0.160.0 及同版本 addons。离线时将两个映射分别换成本地的 `three.module.js` 和 `examples/jsm/` 路径，保留目录末尾斜杠。已有打包工程可安装 `three@0.160.0`，直接导入 [MeshNpr.mjs](../templates/mesh-npr/MeshNpr.mjs)。[demo.mjs](../templates/mesh-npr/demo.mjs) 是一个独立的 8 秒例子，机位、动画周期和配色均可替换。修改 `reference` 中的宽高、锚点和比例就能同步调整相机与画布，长边默认限制在 1280 像素。

<a id="camera"></a>
## 用画面反推正交机位

1. 先找两组互相垂直的地面边，例如铁轨和枕木。确认同方向的远近边保持平行、竖线竖直。若存在明显透视收敛、相机翻滚或非等比缩放，先校正或改用透视匹配。不能只凭一条斜线求解。
2. 画面原点在左上，`u` 向右、`v` 向下。场景 `+Y` 向上，`+X` 投向右上，`+Z` 投向右下。分别量各组长边的 `|Δv/Δu|`，多条边取中位数，得到 `rise` 和 `fall`。相机从 +Z 轴朝 −X 轴偏转。
3. 选一个落地点作为世界原点，记录其像素坐标。用已知高度 H 和投影高度 L 定标，`pixelsPerUnit = L / (H cos(elevation))`。无真实尺寸时可用相对单位。单帧只能确定相对尺度。
4. 用 `at(u,v,y)` 把锚点投回指定高度平面。脚底用地面高度，柜顶用柜高。对同一根竖杆的顶、底分别回投，检查两者的 X、Z 是否重合。不要将所有点压到地面。

```js
import { referenceFrame } from './MeshNpr.mjs';

const { camera, target, at } = referenceFrame({
  width: 720, height: 720, origin: [360, 610],
  rise: 0.425, fall: 0.39, pixelsPerUnit: 130
});
const feet = at(430, 634);
const casingTop = at(369, 418, 1.63);
```

计算关系为 `yaw = atan(√(rise / fall))`、`elevation = asin(√(rise × fall))`。本例俯角约 24°。`rise = fall = 0.5` 才对应 2:1 台阶。若斜率接近零或乘积超出 (0,1)，重新选择可靠的地面长边。镜像画面要同步调整轴向和锚点。

先用简单几何体标出人物、机体、立柱与铁轨。让模型重投影到同一分辨率，比较未参与求解的锚点。整体向同方向偏移先改原点，远端越偏越多先查角度和尺度，只有局部偏移才移动构件。保持参考宽高比，窗口变化时留边或重新计算取景。

## 让构件可动，保持局部细节

- 用倒角板件、轴套和线管确定轮廓，控制台与人物按手掌接触位置对齐。用侧面机位检查支撑点、转轴、线缆插口和活动范围。
- 将部件几何变换到所属关节的局部坐标，再交给 `rigidBatch(material, parts)`。底座、转臂各合一次，动画只改变转臂的 Object3D。需要独立运动的屏幕、活塞、骨骼或形变网格保留自己的绘制方式。
- 每个部件提供 `name, geometry, front, side, top` 以及可选的 `wear, emission, flex, lightMask`。几何须带三分量 position 与 normal。合批保留索引区间 `mesh.userData.indexRanges`，舍弃 UV 等额外属性。保留原始材质的网格不要放入这个批次。源几何由调用者管理。
- 草叶至少保留根、中段和尖端。`flex` 数组长度等于顶点数，值为位移幅度，根为零。用世界位置错开风的相位，按行走区、轨面和设备占地排除草簇。检查风向极值下的穿插和裁切，位移很大时扩大包围体。

## 把材质、受光和动画分开控制

| 要匹配的特征 | 模板中的控制点 | 检查方式 |
| --- | --- | --- |
| 装甲顶面、正面、侧面色差 | `paletteMaterial()` 用世界法线分量平方混合顶点配色。色值由 Three.js 转为线性 RGB | 先关闭局部灯与调色，转动相机，确认同一面不跟着相机变亮 |
| 漆面磨损、锈点 | 在未形变的局部坐标 `vRest` 上做多尺度噪声，`wear` 控制强度 | 暂停并转动关节，锈点应随零件移动。改变单位时同步调整噪声频率 |
| 日照、阴影分区 | `sunCenter / sunRadius / sunTint` 定义世界坐标中的椭球光斑，法线控制朝光面 | 先匹配亮区边界，再调强度。光斑不会自动被墙挡住，用每个部件的 `lightMask`（0 到 1）衰减日照与邻近灯光，保留自发光。动态遮挡需引入真实投影 |
| 设备灯与反弹光 | `lampCenter / lampRadius / lampTint / power` 控制邻近照明，`emission` 控制发光部件 | 移动灯具时每帧用灯具世界位置更新中心。校验亮、灭两帧，避免无关区域染色 |
| 机械动作与屏幕 | 所有姿态、粒子年龄和屏幕内容从时间 t 求值，布局采用固定随机种子 | 分离预热、运动、停留和复位。动态 CRT 可借鉴 [路线 A 的状态函数](../templates/pixel-pbr/CrtScreenCanvas.ts)，改用参考视频的时间点 |

## 超采样和接触暗部

`createPasses(renderer)` 接受正交相机。用 `resize(w,h,scale)` 传入含 DPR 的实际输出像素，默认每轴放大 1.32 倍。先渲染颜色和深度，再做两次低分辨率可分离模糊，最终降采样并合成亮区光晕、深度遮蔽、调色与稳定颗粒。支持半浮点颜色附件时保留 HDR，否则回退到 8 位，检查高亮是否截断。

- `render(scene,camera,0)` 保留降采样，关闭风格后处理。若此时轮廓或阴影有问题，先改几何和光斑。
- 深度差由正交 near/far 还原，再除以当前世界单位每像素的大小。缩放或改变缓冲尺寸后复查细线黑边。这里的邻域深度近似只表现接触暗部，不能代替太阳投影或全局光照。
- 像素开销随每轴倍率的平方增加。先限制 DPR 和最大输出尺寸，必要时把倍率调到 1。卸载时释放 passes、批次几何、材质、控制器及渲染器。

<a id="check"></a>
## 独立复核

以 `?pause=1` 打开示例。等待 `window.__REC__.ready` 后在浏览器控制台执行以下检查，或用 CDP 调用相同接口。示例保留单一风格，跳过展厅和风格切换检查。

```js
const capture = t => {
  window.__REC__.renderAt(t);
  return document.querySelector('canvas').toDataURL();
};
const on = capture(2), raised = window.__REC__.samplePose();
const off = capture(6), lowered = window.__REC__.samplePose();
console.assert(raised.lamp > lowered.lamp && raised.tipV < lowered.tipV,
  'Check lamp power and projected tip height at the initial camera');
console.assert(on !== off && on === capture(10), 'Check motion and loop');
```

`samplePose()` 读取信号臂端点的参考像素坐标和灯光强度。它只能验证动作状态，还要看灯区与臂端的局部截图，避免几何遮挡或错误的着色让动画不可见。

复刻实际视频时，按原片时间轴选择静止、过渡、动作峰值与复位帧。固定机位、分辨率与画幅，逐帧并排检查主体轮廓、遮挡、曝光和接触点。参照 [验收说明](./lookdev-and-gallery-hub.md) 记录亮度和饱和度。沿用现有脚本时，“亮度”统计为整图 RGB 三通道平均值，HSV 饱和度为 S 通道均值除以 255。色彩指标相近仍要检查局部形状和动作时机。
