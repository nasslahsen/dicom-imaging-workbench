/** LaTeX formulas, shared by both languages. Keys are algorithm ids and volume views. */
export const FORMULAS = {
  gaussian_noise: [String.raw`I'(x) = I(x) + n(x),\quad n \sim \mathcal{N}(0, \sigma^2)`],
  salt_pepper: [
    String.raw`I'(x) = \begin{cases} I_{\max} & p = d/2 \\ I_{\min} & p = d/2 \\ I(x) & p = 1-d \end{cases}`,
  ],
  poisson_noise: [
    String.raw`k(x) \sim \mathrm{Poisson}\big(\lambda(x)\big),\quad \lambda \propto I - I_{\min}`,
    String.raw`\mathrm{Var}[k] = \mathbb{E}[k] = \lambda \;\Rightarrow\; \mathrm{SNR} \propto \sqrt{\lambda}`,
  ],
  speckle_noise: [String.raw`I'(x) = I(x)\,\big(1 + n(x)\big),\quad n \sim \mathcal{N}(0, v)`],
  uniform_noise: [
    String.raw`I'(x) = I(x) + n(x),\quad n \sim \mathcal{U}(-a, a),\ \ \sigma^2 = a^2/3`,
  ],
  gaussian: [
    String.raw`G_\sigma(x, y) = \tfrac{1}{2\pi\sigma^2}\, e^{-(x^2+y^2)/2\sigma^2} = g_\sigma(x)\, g_\sigma(y)`,
    String.raw`I' = G_\sigma * I = g_\sigma *_y \big(g_\sigma *_x I\big)`,
  ],
  median: [String.raw`I'(p) = \operatorname{median}\{ I(q) : q \in W_{k\times k}(p) \}`],
  bilateral: [
    String.raw`w_{pq} = G_{\sigma_s}(\lVert p-q\rVert)\; G_{\sigma_r}(|I_p - I_q|)`,
    String.raw`I'(p) = \frac{\sum_q w_{pq}\, I_q}{\sum_q w_{pq}}`,
  ],
  perona_malik: [
    String.raw`\frac{\partial I}{\partial t} = \nabla\cdot\big(c(\lVert\nabla I\rVert)\,\nabla I\big)`,
    String.raw`c(g) = e^{-(g/\kappa)^2}`,
    String.raw`I^{t+1} = I^t + \Delta t \textstyle\sum_{d} c(|\nabla_d I|)\,\nabla_d I`,
  ],
  fft_lowpass: [
    String.raw`I' = \mathcal{F}^{-1}\{ H \cdot \mathcal{F}\{I\} \}`,
    String.raw`H_0(f) = [\,|f| \le f_0\,]`,
    String.raw`H_n(f) = \frac{1}{1 + (|f|/f_0)^{2n}}`,
  ],
  fft_highpass: [String.raw`I' = \mathcal{F}^{-1}\{ (1 - H_{f_0}) \cdot \mathcal{F}\{I\} \}`],
  fft_bandpass: [String.raw`H = H_{f_2}\,\big(1 - H_{f_1}\big)`],
  fft_spectrum: [String.raw`S(u, v) = \log\big(1 + |\mathcal{F}\{I\}(u, v)|\big)`],
  histogram_equalization: [
    String.raw`I'(x) = \frac{\mathrm{CDF}(I(x)) - \mathrm{CDF}_{\min}}{N - \mathrm{CDF}_{\min}}`,
  ],
  clahe: [
    String.raw`h_t \leftarrow \min(h_t,\, \beta\,\bar h_t) + E_t/B`,
    String.raw`I'(x) = \textstyle\sum_{t=1}^{4} w_t(x)\, \mathrm{CDF}_t\big(I(x)\big)`,
  ],
  gamma: [String.raw`I' = I^{\gamma},\quad I \in [0, 1]`],
  stretch: [
    String.raw`I' = \operatorname{clip}\!\left(\frac{I - P_{\ell}}{P_{h} - P_{\ell}},\, 0,\, 1\right)`,
  ],
  otsu: [
    String.raw`\sigma_B^2(t) = \omega_0(t)\,\omega_1(t)\,\big[\mu_0(t) - \mu_1(t)\big]^2`,
    String.raw`t^\star = \arg\max_t \sigma_B^2(t)`,
  ],
  adaptive_threshold: [String.raw`M(x) = \big[\, I(x) - \bar I_{W}(x) > C \,\big]`],
  percentile_threshold: [String.raw`M(x) = \big[\, I(x) > P_k(I) \,\big]`],
  sobel: [
    String.raw`K_x = \tfrac18\begin{bmatrix}-1&0&1\\-2&0&2\\-1&0&1\end{bmatrix}`,
    String.raw`G_x = K_x \star I,\quad G_y = K_x^{\mathsf T} \star I`,
    String.raw`|\nabla I| = \sqrt{G_x^2 + G_y^2}`,
  ],
  prewitt: [
    String.raw`K_x = \tfrac16\begin{bmatrix}-1&0&1\\-1&0&1\\-1&0&1\end{bmatrix}`,
    String.raw`G_x = K_x \star I,\quad G_y = K_x^{\mathsf T} \star I`,
    String.raw`|\nabla I| = \sqrt{G_x^2 + G_y^2}`,
  ],
  marr_hildreth: [
    String.raw`L = \sigma^2\, \nabla^2 (G_\sigma * I)`,
    String.raw`E = \{\, p : \operatorname{sign} L_p \ne \operatorname{sign} L_q,\ |L_p - L_q| > \tau \,\}`,
  ],
  canny: [
    String.raw`1.\ S = G_\sigma * I`,
    String.raw`2.\ |\nabla S|,\ \ \theta = \operatorname{atan2}(G_y, G_x)`,
    String.raw`3.\ |\nabla S|(p) \ge |\nabla S|(p \pm \hat\theta)`,
    String.raw`4.\ \mathcal{H}(T_{\ell},\, T_{h})`,
  ],
  morph_erosion: [String.raw`(I \ominus B)(x) = \min_{b \in B} I(x + b)`],
  morph_dilation: [String.raw`(I \oplus B)(x) = \max_{b \in B} I(x - b)`],
  morph_opening: [String.raw`I \circ B = (I \ominus B) \oplus B`],
  morph_closing: [String.raw`I \bullet B = (I \oplus B) \ominus B`],
  morph_gradient: [String.raw`\nabla_B I = (I \oplus B) - (I \ominus B)`],
  svd: [
    String.raw`I = U \Sigma V^{\mathsf T},\qquad I_k = \sum_{i=1}^{k} \sigma_i\, u_i v_i^{\mathsf T}`,
    String.raw`r = \frac{mn}{k(m + n + 1)}`,
  ],
  jpeg_dct: [
    String.raw`F(u,v) = \tfrac14 C_u C_v \textstyle\sum_{x,y} I_{xy} \cos\tfrac{(2x+1)u\pi}{16} \cos\tfrac{(2y+1)v\pi}{16}`,
    String.raw`\hat F(u,v) = Q(u,v)\,\operatorname{round}\!\big(F(u,v) / Q(u,v)\big)`,
  ],
  haar_wavelet: [
    String.raw`a = \tfrac{x_{2k} + x_{2k+1}}{\sqrt2},\quad d = \tfrac{x_{2k} - x_{2k+1}}{\sqrt2}`,
    String.raw`\hat c = c \cdot [\,|c| \ge \tau \ \lor\ c \in A\,]`,
  ],
  mpr: [String.raw`C_j(z, x) = V(z, j, x)`, String.raw`S_i(z, y) = V(z, y, i)`],
  mip: [String.raw`\mathrm{MIP}(x, y) = \max_{z \in Z} V(x, y, z)`],
  minip: [String.raw`\mathrm{MinIP}(x, y) = \min_{z \in Z} V(x, y, z)`],
  mean: [String.raw`\mathrm{MeanIP}(x, y) = \tfrac{1}{|Z|}\sum_{z \in Z} V(x, y, z)`],
  volume: [
    String.raw`C = \sum_{i} c_i\, \alpha_i \prod_{j<i} (1 - \alpha_j)`,
    String.raw`(c_i, \alpha_i) = T\big(V(x_i)\big),\quad n = -\nabla V / \lVert \nabla V \rVert`,
  ],
  surface: [String.raw`S = \{\, x \in \mathbb{R}^3 : V(x) = \ell \,\}`],
} satisfies Record<string, string[]>

export type TheoryId = keyof typeof FORMULAS

export interface TheoryText {
  what: string
  when: string
  caveat: string
}
