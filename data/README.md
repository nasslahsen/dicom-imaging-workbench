# Sample data

Fifteen public, de-identified DICOM series ship with the repository so that the app works right after cloning, with no download. The 7-tesla brain comes from [Zenodo](https://zenodo.org/records/5035757) and the whole-body CT from the [NCI Imaging Data Commons](https://portal.imaging.datacommons.cancer.gov/) (IDC). The others come from [The Cancer Imaging Archive (TCIA)](https://www.cancerimagingarchive.net/), through its mirror in IDC. [`manifest.json`](manifest.json) lists every file with its SHA-256, the source UIDs and the licence.

| Folder | Content | Collection and patient | Licence |
|---|---|---|---|
| `mr-brain-7t/` | Brain MRI, 7 T, T1, 334 axial slices, 320 × 440, 0.5 × 0.5 × 0.5 mm (Siemens 7 T) | Lüsebrink et al., healthy volunteer `sub-01` | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `mr-brain-detail/` | Same acquisition, 36 axial slices, 640 × 880, 0.25 × 0.25 × 1 mm | Lüsebrink et al., `sub-01` | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `mr-brain-t2/` | Brain MRI, 3-D T2 SPACE, 192 axial slices, 256 × 256, 0.98 × 0.98 × 1 mm | ReMIND, `ReMIND-053` | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| `xr-skull/` | Skull X-ray, side view, 1 image, 2306 × 1841, 0.148 mm (Siemens Fluorospot Compact FD) | CMB-MML, `MSB-06699` | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| `mr-spine/` | Spine MRI, T2, 17 sagittal slices, 800 × 800, 0.47 × 0.47 × 3.3 mm (Philips Ingenia Ambition X) | CMB-MML, `MSB-03406` | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| `xr-shoulder/` | Shoulder X-ray, 1 image, 1983 × 1877, 0.154 mm (Oehm und Rehbein) | VAREPOP-APOLLO, `AP-2CM3` | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| `xr-elbow/` | Elbow X-ray, two views on 1 image, 2446 × 2010, 0.175 mm (Konica Minolta CS-7) | VAREPOP-APOLLO, `AP-ANXW` | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| `mg-breast/` | Digital mammogram, 4 images, 1914 × 2294, 0.094 mm | CMMD, `D2-0552` | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| `ct-heart/` | Contrast CT of the heart, ECG-gated, 153 axial slices, 512 × 512, 0.41 × 0.41 × 0.9 mm (Siemens SOMATOM Definition Flash) | VAREPOP-APOLLO, `AP-26JK` | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| `ct-chest/` | Chest CT, 101 axial slices, 512 × 512, 0.63 × 0.63 × 3 mm (Siemens Sensation 16) | LIDC-IDRI, `LIDC-IDRI-0365` | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) |
| `ct-abdomen/` | Abdomen and pelvis CT, 144 axial slices, 512 × 512, 0.79 × 0.79 × 3 mm (Siemens SOMATOM Definition Edge) | CMB-MEL, `MSB-07612` | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| `mr-hips/` | Hips MRI, T1, 34 coronal slices, 384 × 384, 0.99 × 0.99 × 5 mm (Siemens Aera) | CMB-LCA, `MSB-08583` | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| `ct-body/` | CT from head to toe, 434 axial slices, 518 × 516, 0.94 × 0.94 × 4 mm (GE) | NLM Visible Human Project, `VHP-F` | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| `ct-legs/` | CT angiography from the abdomen to the feet, 331 axial slices, 512 × 512, 0.78 × 0.78 × 4 mm (Toshiba Aquilion ONE) | VAREPOP-APOLLO, `AP-DCLM` | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| `xr-knee/` | Knee X-ray, 2 images, 2010 × 2446, 0.175 mm (Konica Minolta CS-7) | VAREPOP-APOLLO, `AP-ANXW` | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |

The 7-tesla brain is of a healthy volunteer who gave written consent to share all the data publicly. The whole-body CT is of a body donor. The others are cancer research collections, so some scans show disease.

The identifiers above are the pseudonyms assigned by the publishers. The TCIA files carry `PatientIdentityRemoved = YES`, and TCIA shifted their dates.

## Modification

The pixels of the TCIA and IDC scans are unchanged, except in `xr-elbow` and `xr-knee`. These edits were made:

- Ethnic Group (0010,2160), which TCIA keeps under its "patient characteristics" option, was removed from `ct-chest`, `ct-abdomen` and `mr-hips`.
- Private (vendor) elements were removed from `mr-spine`, `ct-heart`, `ct-abdomen`, `mr-hips`, `ct-legs`, `mg-breast` and the X-rays.
- `ct-heart` keeps one slice in three, `ct-legs` one in two and `ct-body` one in four.
- `xr-elbow` and `xr-knee` were averaged over 2 × 2 pixels.
- In `ct-body`, the elements naming the equipment and site, the serial number and the comments were removed.

The files of `mr-brain-t2` are byte-identical to the source.

The 7-tesla brain was published as NIfTI (the mean of eight registered 0.25 mm scans, `sub-01_avg-04_T1w.nii.gz`) and converted to DICOM for this repository:

- `mr-brain-7t` averages it to 0.5 mm voxels and leaves out the slices below the brain.
- `mr-brain-detail` keeps 0.25 mm pixels, averages it to 1 mm slices and keeps 36 of them.
- In both, the right side of the head, which wrapped around to the other edge of the field of view, was moved back into place.

### Lighter copies in the browser version

`make browser` builds a version without a server, with lighter copies of most scans:

- `ct-body`, `ct-legs`, `mg-breast` and the X-rays are averaged over 2 × 2 pixels.
- Values are rounded to multiples of 8 in `mr-brain-7t` and `mr-brain-detail`, 4 HU in `ct-heart`, `ct-chest` and `ct-abdomen`, and 2 HU in `ct-body` and `ct-legs`.
- The headers mark these images as derived. The other scans are unchanged.

## Privacy check

`make check-samples` (or `cd backend && python -m app.core.deid`) reads every series listed in the manifest, walks each header including nested sequences, and fails if a name, birth date, institution or other identifier is present. CI runs the same check.

## Your uploads

Files you upload are stored in `data/uploads/`, which git ignores. The bundled series cannot be deleted from the interface.

## Required citations

### Brain MRI, 7 T

> Lüsebrink, F., Sciarra, A., Mattern, H., Yakupov, R., & Speck, O. (2017). Data from: T1-weighted in vivo human whole brain MRI dataset with an ultrahigh isotropic resolution of 250 μm [Data set]. Dryad. https://doi.org/10.5061/dryad.38s74

> Lüsebrink, F., Sciarra, A., Mattern, H., Yakupov, R., & Speck, O. (2017). T1-weighted in vivo human whole brain MRI dataset with an ultrahigh isotropic resolution of 250 μm. Scientific Data, 4, 170032. https://doi.org/10.1038/sdata.2017.32

### Brain MRI, T2: ReMIND

> Juvekar, P., Dorent, R., Kögl, F., Torio, E., Barr, C., Rigolo, L., Galvin, C., Jowkar, N., Kazi, A., Haouchine, N., Cheema, H., Navab, N., Pieper, S., Wells, W. M., Bi, W. L., Golby, A., Frisken, S., & Kapur, T. (2023). The Brain Resection Multimodal Imaging Database (ReMIND) (Version 1) [Data set]. The Cancer Imaging Archive. https://doi.org/10.7937/3RAG-D070

> Juvekar, P., et al. (2024). ReMIND: The Brain Resection Multimodal Imaging Database. Scientific Data, 11(1). https://doi.org/10.1038/s41597-024-03295-z

### Spine, abdomen, hips and skull: Cancer Moonshot Biobank

> Cancer Moonshot Biobank. (2022). Cancer Moonshot Biobank – Multiple Myeloma Collection (CMB-MML) [Data set]. The Cancer Imaging Archive. https://doi.org/10.7937/SZKB-SW39

> Cancer Moonshot Biobank. (2022). Cancer Moonshot Biobank – Melanoma Collection (CMB-MEL) (Version 12) [Data set]. The Cancer Imaging Archive. https://doi.org/10.7937/GWSP-WH72

> Cancer Moonshot Biobank. (2022). Cancer Moonshot Biobank – Lung Cancer Collection (CMB-LCA) [Data set]. The Cancer Imaging Archive. https://doi.org/10.7937/3CX3-S132

Data used in this publication were generated by the National Cancer Institute's Cancer Moonshot Biobank.

### Heart, leg arteries, shoulder, elbow and knee: VAREPOP-APOLLO

> The Research for Precision Oncology Program & The Applied Proteogenomics Organizational Learning and Outcomes (APOLLO) Research Network. (2024). VA Research Precision Oncology Program (APOLLO) (VAREPOP-APOLLO) (Version 3) [Data set]. The Cancer Imaging Archive. https://doi.org/10.7937/GHKN-MD15

These data were generated by the Veterans Health Administration's Research for Precision Oncology Program and the APOLLO Research Network.

### Mammogram: CMMD

> Cui, C., Li, L., Cai, H., Fan, Z., Zhang, L., Dan, T., Li, J., & Wang, J. (2021). The Chinese Mammography Database (CMMD): An online mammography database with biopsy confirmed types for machine diagnosis of breast [Data set]. The Cancer Imaging Archive. https://doi.org/10.7937/tcia.eqde-4b16

> Cai, H., Huang, Q., Rong, W., Song, Y., Li, J., Wang, J., Chen, J., & Li, L. (2019). Breast Microcalcification Diagnosis Using Deep Convolutional Neural Network from Digital Mammograms. Computational and Mathematical Methods in Medicine, 2019, 1-10. https://doi.org/10.1155/2019/2717454

> Wang, J., Yang, X., Cai, H., Tan, W., Jin, C., & Li, L. (2016). Discrimination of Breast Cancer with Microcalcifications on Mammography by Deep Learning. Scientific Reports, 6(1). https://doi.org/10.1038/srep27327

### Whole body: Visible Human Project

> Fedorov, A. (2026). VHP-WholeBody-Volumes: Reconstructed continuous whole-body CT and cryosection volumes for the NLM Visible Human Project collection [Data set]. Zenodo. https://doi.org/10.5281/zenodo.24544425

> Clunie, D., Clifford, W., Pot, D., Wagner, U., Farahani, K., Kim, E., & Fedorov, A. (2024). DICOM converted images for the NLM-Visible-Human-Project collection [Data set]. Zenodo. https://doi.org/10.5281/zenodo.12690049

Courtesy of the U.S. National Library of Medicine.

### Chest CT: LIDC-IDRI

> Armato III, S. G., McLennan, G., Bidaut, L., McNitt-Gray, M. F., Meyer, C. R., Reeves, A. P., … Clarke, L. P. (2015). Data From LIDC-IDRI [Data set]. The Cancer Imaging Archive. https://doi.org/10.7937/K9/TCIA.2015.LO9QL9SX

> Armato III, S. G., et al. (2011). The Lung Image Database Consortium (LIDC) and Image Database Resource Initiative (IDRI): A completed reference database of lung nodules on CT scans. Medical Physics, 38(2), 915-931. https://doi.org/10.1118/1.3528204

### TCIA and IDC

> Clark, K., Vendt, B., Smith, K., Freymann, J., Kirby, J., Koppel, P., … Prior, F. (2013). The Cancer Imaging Archive (TCIA): Maintaining and Operating a Public Information Repository. Journal of Digital Imaging, 26(6), 1045-1057. https://doi.org/10.1007/s10278-013-9622-7

> Fedorov, A., et al. (2023). National Cancer Institute Imaging Data Commons: Toward Transparency, Reproducibility, and Scalability in Imaging Artificial Intelligence. RadioGraphics, 43(12). https://doi.org/10.1148/rg.230180
