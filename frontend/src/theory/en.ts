import type { TheoryId, TheoryText } from './formulas'

export const theoryEn: Record<TheoryId, TheoryText> = {
  gaussian_noise: {
    what: 'Adds independent, zero-mean Gaussian noise to every pixel; σ is a percentage of the image’s central intensity range, so the same setting means the same visual strength on CT and MR.',
    when: 'The standard test bench for denoisers: add noise, then chain a filter and watch PSNR/SSIM recover.',
    caveat:
      'Magnitude MR noise is Rician, and CT noise is correlated by reconstruction; white Gaussian noise is a simplification of both.',
  },
  salt_pepper: {
    what: 'Replaces a fraction d of pixels with the image minimum or maximum (impulse noise).',
    when: 'Shows why a median filter beats linear smoothing on outliers: chain it with a 3×3 median.',
    caveat:
      'Rare in modern scanners; it models dead or saturated detector elements and transmission errors.',
  },
  poisson_noise: {
    what: 'Treats the (shifted) intensities as expected photon counts, with the given number of photons at the 99th percentile, and redraws each pixel from a Poisson law: variance equals the mean.',
    when: 'Illustrates dose: halving the photons increases relative noise by √2.',
    caveat:
      'In CT, quantum noise arises in the projections and is shaped by filtered back-projection; image-domain Poisson noise is only a teaching approximation.',
  },
  speckle_noise: {
    what: 'Multiplicative noise: each pixel is scaled by (1 + n). Bright regions get noisier than dark ones.',
    when: 'Mimics coherent-imaging speckle (ultrasound, OCT, SAR). Useful to test edge-preserving filters.',
    caveat: 'Applied to the non-negative shifted image; it is not a physical model for CT or MR.',
  },
  uniform_noise: {
    what: 'Additive noise drawn uniformly from [−a, a]; bounded, unlike Gaussian noise.',
    when: 'Models quantisation error and bounded perturbations in robustness tests.',
    caveat: 'Physically less realistic than Gaussian or Poisson noise for medical images.',
  },
  gaussian: {
    what: 'Convolves the image with a Gaussian kernel, implemented as two 1-D convolutions (the kernel is separable). The kernel shown is truncated at 3σ.',
    when: 'General-purpose noise reduction and the pre-smoothing step of most edge detectors.',
    caveat:
      'Blurs edges as much as noise; σ is in pixels, so the physical blur depends on the pixel spacing.',
  },
  median: {
    what: 'Replaces each pixel by the median of its k×k neighbourhood: a non-linear rank filter.',
    when: 'Removes impulse noise while keeping step edges sharp.',
    caveat: 'Rounds corners and erases structures thinner than half the window.',
  },
  bilateral: {
    what: 'Averages neighbours weighted by both distance (σ spatial) and intensity difference (σ range), so pixels across an edge barely contribute.',
    when: 'Edge-preserving denoising; compare it with the Gaussian at the same σ.',
    caveat:
      'Too large σ range makes it a plain Gaussian blur; too small leaves noise and can create a “cartoon” look.',
  },
  perona_malik: {
    what: 'Iterates a diffusion equation whose conductance falls off with the gradient: flat regions are smoothed, strong edges (|∇I| ≫ κ) block the flow. Borders are zero-flux.',
    when: 'Classic edge-preserving smoothing before segmentation.',
    caveat:
      'The explicit scheme is stable only for Δt ≤ 0.25; many iterations produce piecewise-constant “staircasing”.',
  },
  fft_lowpass: {
    what: 'Multiplies the Fourier transform by a low-pass transfer function H and transforms back. Order 0 is the ideal (brick-wall) filter; higher orders are Butterworth filters with a smooth roll-off.',
    when: 'Shows the link between spatial blur and frequency content; compare ideal vs Butterworth.',
    caveat:
      'The ideal filter produces Gibbs ringing next to strong edges, visible around the skull or the ribs.',
  },
  fft_highpass: {
    what: 'Removes low frequencies (1 − H_low): what is left are edges and fine texture. The result is a signed map, displayed with zero as mid-grey.',
    when: 'Edge enhancement and the basis of unsharp masking.',
    caveat: 'Amplifies noise; the image mean (DC component) is removed.',
  },
  fft_bandpass: {
    what: 'Keeps a ring of frequencies between two cut-offs, isolating structures of a given size.',
    when: 'Texture analysis and scale-selective enhancement.',
    caveat: 'Cut-offs are fractions of the Nyquist frequency, i.e. relative to the pixel size.',
  },
  fft_spectrum: {
    what: 'Displays log(1 + |F|), centred on the zero frequency. Distance from the centre is spatial frequency; direction is orientation.',
    when: 'Reveals periodic artefacts and anisotropy. On the thick-slice brain MRI, the bright central rectangle shows that the image was zero-filled from a smaller acquisition matrix.',
    caveat: 'Phase is discarded, yet it carries most of the structure.',
  },
  histogram_equalization: {
    what: 'Maps each grey level through the cumulative histogram so that the output histogram is as flat as possible. Operates on the displayed (windowed) intensities.',
    when: 'Quick global contrast boost of a low-contrast display.',
    caveat: 'Amplifies noise in large uniform regions and is not quantitative (HU are lost).',
  },
  clahe: {
    what: 'Equalises the image tile by tile on a grid, clipping each tile’s histogram at β times its mean bin (the excess E_t is spread over the B bins), then blends the four nearest tile mappings bilinearly.',
    when: 'Local contrast enhancement widely used for display (chest X-ray, fundus, MR).',
    caveat: 'Higher clip limits and smaller tiles amplify noise; results are not quantitative.',
  },
  gamma: {
    what: 'Power-law mapping of display intensities: γ < 1 expands the dark range, γ > 1 the bright range.',
    when: 'Perceptual adjustment of the grey-scale response.',
    caveat: 'Non-linear: intensity differences and ratios are no longer preserved.',
  },
  stretch: {
    what: 'Linearly maps the interval between two percentiles to the full display range, clipping the rest.',
    when: 'Automatic contrast (“auto-levels”) that ignores a few outliers.',
    caveat: 'Very low or high percentiles let background or metal dominate the mapping.',
  },
  otsu: {
    what: 'Chooses the global threshold that maximises the between-class variance of the histogram, with no parameter. The threshold is reported in scanner units (HU for CT) and drawn on the histogram.',
    when: 'Bimodal histograms: body vs air on CT, tissue vs background on MR.',
    caveat:
      'Finds one split only; with three or more tissue classes it separates the two dominant ones.',
  },
  adaptive_threshold: {
    what: 'Marks a pixel as foreground when it exceeds the mean of its neighbourhood by more than C; the threshold follows slow intensity changes.',
    when: 'Uneven illumination or coil-sensitivity shading in MR.',
    caveat:
      'Responds to local contrast, so large uniform objects appear hollow; the window must exceed the object size.',
  },
  percentile_threshold: {
    what: 'Keeps the pixels above the k-th percentile of the slice; the equivalent intensity (HU on CT) is reported.',
    when: 'Modality-independent manual thresholding and exploring the histogram.',
    caveat: 'The absolute threshold changes from slice to slice because the histogram does.',
  },
  sobel: {
    what: 'Estimates the image gradient with 3×3 derivative kernels that also smooth across the derivative direction; displays |∇I|. Gx and Gy are shown as steps.',
    when: 'Fast first-derivative edge strength.',
    caveat:
      'Produces thick responses and is noise-sensitive; it is a gradient map, not a set of edges.',
  },
  prewitt: {
    what: 'Like Sobel, with uniform instead of [1, 2, 1] smoothing weights.',
    when: 'Compare with Sobel to see the effect of the smoothing profile on noise.',
    caveat: 'Slightly less isotropic and more noise-sensitive than Sobel.',
  },
  marr_hildreth: {
    what: 'Computes the scale-normalised Laplacian of Gaussian and marks its zero-crossings, keeping only crossings with a large enough jump.',
    when: 'Scale-space edge detection; σ selects the size of structures.',
    caveat:
      'Zero-crossings form closed contours, including along weak, noisy transitions; raise the jump threshold.',
  },
  canny: {
    what: 'Hand-written in four stages: Gaussian smoothing, Sobel gradient, non-maximum suppression along the gradient direction, and hysteresis ℋ (pixels above T_ℓ survive only if connected to one above T_h). The first three stages are shown.',
    when: 'The reference edge detector: thin, well-localised, connected edges.',
    caveat:
      'Thresholds are percentages of the maximum gradient on this slice, so they adapt to contrast but not to noise level.',
  },
  morph_erosion: {
    what: 'Each pixel becomes the minimum over a disk: bright structures shrink, small bright spots disappear.',
    when: 'Separating touching objects, removing thin bright artefacts, shrinking masks.',
    caveat: 'Destroys structures smaller than the disk; usually combined with dilation.',
  },
  morph_dilation: {
    what: 'Each pixel becomes the maximum over a disk: bright structures grow, small dark holes fill.',
    when: 'Closing gaps and growing masks.',
    caveat: 'Merges nearby structures when the disk is too large.',
  },
  morph_opening: {
    what: 'Erosion then dilation: removes bright details smaller than the disk while roughly preserving larger shapes.',
    when: 'Cleaning thresholded masks; chain it after Otsu.',
    caveat: 'Breaks thin connections (isthmuses) between objects.',
  },
  morph_closing: {
    what: 'Dilation then erosion: fills dark gaps smaller than the disk.',
    when: 'Filling holes in masks and bridging small breaks.',
    caveat: 'Can fill real cavities or join separate objects.',
  },
  morph_gradient: {
    what: 'Dilation minus erosion: a boundary-strength map with no derivative.',
    when: 'Outlining regions, especially after thresholding.',
    caveat: 'Edges are about two disk radii thick.',
  },
  svd: {
    what: 'Keeps the k largest singular values of the image matrix: the best rank-k approximation in the least-squares sense (Eckart-Young).',
    when: 'Shows energy compaction and low-rank structure; watch the singular-value curve and the energy kept.',
    caveat:
      'Not used by any imaging standard; artefacts are horizontal/vertical streaks, not blocks.',
  },
  jpeg_dct: {
    what: 'JPEG’s lossy core: 8×8 block DCT, division by the standard luminance quantisation table scaled by the quality factor, rounding, and reconstruction. Entropy coding is not included.',
    when: 'Shows block artefacts, loss of fine texture and how quantisation creates sparsity.',
    caveat:
      'Intensities are mapped to 0…255 first, as JPEG baseline expects; DICOM uses lossless or JPEG 2000 compression for diagnostic images.',
  },
  haar_wavelet: {
    what: 'Multi-level orthonormal Haar transform; the approximation band A is always kept and only the largest detail coefficients survive (hard thresholding).',
    when: 'Compare with the DCT: no block grid, but blocky Haar artefacts at high compression. Wavelets are the basis of JPEG 2000 (with smoother wavelets).',
    caveat: 'The coefficient ratio ignores entropy coding, so it is not a file-size ratio.',
  },
  mpr: {
    what: 'Multiplanar reformation: axial, coronal (C_j) and sagittal (S_i) planes through the same point, displayed with square millimetre pixels (slice spacing is taken into account).',
    when: 'Understanding 3-D anatomy from a stack of slices.',
    caveat:
      'Thick slices (e.g. 5 mm on the thick-slice brain MRI) make coronal and sagittal views look stretched and blocky.',
  },
  mip: {
    what: 'Keeps the brightest voxel along each ray through a slab or the whole volume.',
    when: 'Contrast-enhanced vessels, bone, lung nodules (thin-slab MIP).',
    caveat: 'Loses depth: overlapping bright structures hide each other.',
  },
  minip: {
    what: 'Keeps the darkest voxel along each ray.',
    when: 'Airways and air trapping on chest CT (with a lung window).',
    caveat: 'Very sensitive to noise and to air outside the body; use a thin slab.',
  },
  mean: {
    what: 'Averages voxels along each ray: a synthetic thick slice.',
    when: 'Noise reduction at the cost of resolution along the projection.',
    caveat: 'Superimposes all structures along the ray.',
  },
  volume: {
    what: 'Casts a ray through the volume for each pixel (Levoy, 1988). A transfer function T turns the intensity of every sample into a colour and an opacity, and the gradient of the volume lights it.',
    when: 'Showing bone, contrast-filled vessels and soft tissue together, or looking inside with a cut.',
    caveat:
      'The colours are a choice, not a measurement: tissues with the same intensity get the same colour, and what is hidden depends on the preset.',
  },
  surface: {
    what: 'Extracts the iso-surface V = ℓ with marching cubes (scikit-image) on a lightly smoothed, downsampled volume, with voxel spacing in millimetres.',
    when: 'Bone on CT (ℓ ≈ 250 HU); skin or brain boundaries on MR.',
    caveat:
      'A single threshold cannot separate tissues with overlapping intensities; on CT the couch may appear too.',
  },
}
