import type { TheoryId, TheoryText } from './formulas'

export const theoryFr: Record<TheoryId, TheoryText> = {
  gaussian_noise: {
    what: 'Ajoute à chaque pixel un bruit gaussien indépendant de moyenne nulle ; σ est un pourcentage de la plage centrale des intensités, si bien qu’un même réglage produit la même force visuelle en CT et en IRM.',
    when: 'Le banc d’essai classique des débruiteurs : ajoutez du bruit, enchaînez un filtre et regardez PSNR et SSIM remonter.',
    caveat:
      'Le bruit d’IRM en magnitude est ricien, celui du CT est corrélé par la reconstruction : le bruit blanc gaussien simplifie les deux.',
  },
  salt_pepper: {
    what: 'Remplace une fraction d des pixels par le minimum ou le maximum de l’image (bruit impulsionnel).',
    when: 'Montre pourquoi le médian bat le lissage linéaire sur les valeurs aberrantes : enchaînez un médian 3×3.',
    caveat:
      'Rare sur les scanners modernes ; il modélise des éléments de détecteur morts ou saturés et des erreurs de transmission.',
  },
  poisson_noise: {
    what: 'Interprète les intensités (décalées) comme des nombres de photons attendus, avec le nombre indiqué au 99ᵉ percentile, et retire chaque pixel selon une loi de Poisson : la variance égale la moyenne.',
    when: 'Illustre l’effet de la dose : diviser les photons par deux augmente le bruit relatif d’un facteur √2.',
    caveat:
      'En CT, le bruit quantique naît dans les projections et est mis en forme par la rétroprojection filtrée ; un bruit de Poisson dans l’image n’est qu’une approximation pédagogique.',
  },
  speckle_noise: {
    what: 'Bruit multiplicatif : chaque pixel est multiplié par (1 + n). Les zones claires deviennent plus bruitées que les zones sombres.',
    when: 'Imite le speckle de l’imagerie cohérente (échographie, OCT, SAR). Utile pour tester les filtres qui préservent les contours.',
    caveat:
      'Appliqué à l’image décalée pour être positive ; ce n’est pas un modèle physique du CT ni de l’IRM.',
  },
  uniform_noise: {
    what: 'Bruit additif tiré uniformément dans [−a, a] ; borné, contrairement au bruit gaussien.',
    when: 'Modélise l’erreur de quantification et les perturbations bornées dans les tests de robustesse.',
    caveat:
      'Physiquement moins réaliste que le bruit gaussien ou de Poisson pour les images médicales.',
  },
  gaussian: {
    what: 'Convolue l’image par un noyau gaussien, implémenté comme deux convolutions 1D (le noyau est séparable). Le noyau affiché est tronqué à 3σ.',
    when: 'Réduction de bruit polyvalente et pré-lissage de la plupart des détecteurs de contours.',
    caveat:
      'Floute autant les contours que le bruit ; σ est en pixels, donc le flou physique dépend de la taille du pixel.',
  },
  median: {
    what: 'Remplace chaque pixel par la médiane de son voisinage k×k : un filtre de rang non linéaire.',
    when: 'Élimine le bruit impulsionnel en gardant les marches nettes.',
    caveat: 'Arrondit les coins et efface les structures plus fines que la demi-fenêtre.',
  },
  bilateral: {
    what: 'Moyenne les voisins pondérés à la fois par la distance (σ spatial) et par l’écart d’intensité (σ intensité) : les pixels de l’autre côté d’un contour ne comptent presque pas.',
    when: 'Débruitage qui préserve les contours ; comparez-le au gaussien de même σ.',
    caveat:
      'Un σ intensité trop grand en fait un simple flou gaussien ; trop petit, il laisse le bruit et donne un aspect « dessin animé ».',
  },
  perona_malik: {
    what: 'Itère une équation de diffusion dont la conductance décroît avec le gradient : les zones homogènes sont lissées, les contours forts (|∇I| ≫ κ) bloquent le flux. Les bords de l’image sont à flux nul.',
    when: 'Lissage classique préservant les contours avant une segmentation.',
    caveat:
      'Le schéma explicite n’est stable que pour Δt ≤ 0,25 ; beaucoup d’itérations donnent un aspect en « marches d’escalier ».',
  },
  fft_lowpass: {
    what: 'Multiplie la transformée de Fourier par une fonction de transfert passe-bas H puis revient au domaine spatial. L’ordre 0 est le filtre idéal (coupure franche) ; les ordres supérieurs sont des filtres de Butterworth à décroissance douce.',
    when: 'Montre le lien entre flou spatial et contenu fréquentiel ; comparez idéal et Butterworth.',
    caveat:
      'Le filtre idéal produit des oscillations de Gibbs près des contours forts, visibles autour du crâne ou des côtes.',
  },
  fft_highpass: {
    what: 'Supprime les basses fréquences (1 − H_bas) : il reste les contours et la texture fine. Le résultat est une carte signée, affichée avec le zéro en gris moyen.',
    when: 'Rehaussement des contours et principe du masque flou.',
    caveat: 'Amplifie le bruit ; la moyenne de l’image (composante continue) disparaît.',
  },
  fft_bandpass: {
    what: 'Conserve un anneau de fréquences entre deux coupures, isolant les structures d’une taille donnée.',
    when: 'Analyse de texture et rehaussement sélectif en échelle.',
    caveat:
      'Les coupures sont des fractions de la fréquence de Nyquist, donc relatives à la taille du pixel.',
  },
  fft_spectrum: {
    what: 'Affiche log(1 + |F|), centré sur la fréquence nulle. La distance au centre est la fréquence spatiale, la direction l’orientation.',
    when: 'Révèle les artefacts périodiques et l’anisotropie. Sur l’IRM du cerveau à coupes épaisses, le rectangle central lumineux montre que l’image a été interpolée par zéro-padding depuis une matrice d’acquisition plus petite.',
    caveat: 'La phase est ignorée, alors qu’elle porte l’essentiel de la structure.',
  },
  histogram_equalization: {
    what: 'Fait passer chaque niveau de gris par l’histogramme cumulé pour rendre l’histogramme de sortie aussi plat que possible. Opère sur les intensités affichées (fenêtrées).',
    when: 'Renforcement global et rapide d’un affichage peu contrasté.',
    caveat:
      'Amplifie le bruit dans les grandes zones uniformes et n’est pas quantitatif (les HU sont perdues).',
  },
  clahe: {
    what: 'Égalise l’image tuile par tuile sur une grille, en écrêtant l’histogramme de chaque tuile à β fois sa classe moyenne (l’excédent E_t est réparti sur les B classes), puis mélange bilinéairement les quatre correspondances les plus proches.',
    when: 'Rehaussement local du contraste très utilisé pour l’affichage (radiographie thoracique, fond d’œil, IRM).',
    caveat:
      'Une limite d’écrêtage élevée et des tuiles petites amplifient le bruit ; le résultat n’est pas quantitatif.',
  },
  gamma: {
    what: 'Loi de puissance sur les intensités affichées : γ < 1 dilate les sombres, γ > 1 les claires.',
    when: 'Ajustement perceptif de la réponse en niveaux de gris.',
    caveat: 'Non linéaire : les écarts et rapports d’intensité ne sont plus conservés.',
  },
  stretch: {
    what: 'Étire linéairement l’intervalle entre deux percentiles sur toute la dynamique d’affichage et écrête le reste.',
    when: 'Contraste automatique (« niveaux auto ») qui ignore quelques valeurs aberrantes.',
    caveat: 'Des percentiles trop extrêmes laissent le fond ou le métal dicter la correspondance.',
  },
  otsu: {
    what: 'Choisit le seuil global qui maximise la variance inter-classes de l’histogramme, sans paramètre. Le seuil est donné en unités du scanner (HU en CT) et tracé sur l’histogramme.',
    when: 'Histogrammes bimodaux : corps contre air en CT, tissus contre fond en IRM.',
    caveat:
      'Ne trouve qu’une coupure : avec trois classes de tissus ou plus, il sépare les deux dominantes.',
  },
  adaptive_threshold: {
    what: 'Classe un pixel en premier plan s’il dépasse la moyenne de son voisinage de plus de C ; le seuil suit les variations lentes d’intensité.',
    when: 'Éclairement inégal ou ombrage dû à la sensibilité des antennes en IRM.',
    caveat:
      'Réagit au contraste local : les grands objets uniformes paraissent creux ; la fenêtre doit dépasser la taille de l’objet.',
  },
  percentile_threshold: {
    what: 'Garde les pixels au-dessus du k-ième percentile de la coupe ; l’intensité équivalente (HU en CT) est indiquée.',
    when: 'Seuillage manuel indépendant de la modalité et exploration de l’histogramme.',
    caveat: 'Le seuil absolu change d’une coupe à l’autre, puisque l’histogramme change.',
  },
  sobel: {
    what: 'Estime le gradient avec des noyaux dérivateurs 3×3 qui lissent aussi perpendiculairement ; affiche |∇I|. Gx et Gy sont montrés comme étapes.',
    when: 'Intensité de contour rapide au premier ordre.',
    caveat:
      'Réponses épaisses et sensibles au bruit ; c’est une carte de gradient, pas un ensemble de contours.',
  },
  prewitt: {
    what: 'Comme Sobel, avec des poids de lissage uniformes au lieu de [1, 2, 1].',
    when: 'À comparer à Sobel pour voir l’effet du profil de lissage sur le bruit.',
    caveat: 'Un peu moins isotrope et plus sensible au bruit que Sobel.',
  },
  marr_hildreth: {
    what: 'Calcule le laplacien de gaussienne normalisé en échelle et marque ses passages par zéro, en ne gardant que ceux dont le saut est assez grand.',
    when: 'Détection de contours dans l’espace des échelles ; σ choisit la taille des structures.',
    caveat:
      'Les passages par zéro forment des contours fermés, y compris sur des transitions faibles et bruitées ; augmentez le seuil de saut.',
  },
  canny: {
    what: 'Écrit à la main en quatre étapes : lissage gaussien, gradient de Sobel, suppression des non-maxima le long du gradient et hystérésis ℋ (un pixel au-dessus de T_ℓ ne survit que s’il touche un pixel au-dessus de T_h). Les trois premières étapes sont affichées.',
    when: 'Le détecteur de référence : contours fins, bien localisés et connectés.',
    caveat:
      'Les seuils sont des pourcentages du gradient maximal de la coupe : ils s’adaptent au contraste mais pas au niveau de bruit.',
  },
  morph_erosion: {
    what: 'Chaque pixel devient le minimum sur un disque : les structures claires rétrécissent, les petits points clairs disparaissent.',
    when: 'Séparer des objets qui se touchent, supprimer des artefacts clairs fins, réduire des masques.',
    caveat:
      'Détruit les structures plus petites que le disque ; se combine en général avec la dilatation.',
  },
  morph_dilation: {
    what: 'Chaque pixel devient le maximum sur un disque : les structures claires grossissent, les petits trous sombres se comblent.',
    when: 'Refermer des lacunes et agrandir des masques.',
    caveat: 'Fusionne les structures voisines si le disque est trop grand.',
  },
  morph_opening: {
    what: 'Érosion puis dilatation : supprime les détails clairs plus petits que le disque en conservant à peu près les grandes formes.',
    when: 'Nettoyer un masque seuillé ; enchaînez-la après Otsu.',
    caveat: 'Coupe les liaisons fines (isthmes) entre objets.',
  },
  morph_closing: {
    what: 'Dilatation puis érosion : comble les interstices sombres plus petits que le disque.',
    when: 'Remplir les trous des masques et relier de petites coupures.',
    caveat: 'Peut remplir de vraies cavités ou relier des objets distincts.',
  },
  morph_gradient: {
    what: 'Dilatation moins érosion : une carte d’intensité de frontière, sans dérivée.',
    when: 'Tracer le contour des régions, surtout après un seuillage.',
    caveat: 'Les contours ont une épaisseur d’environ deux rayons de disque.',
  },
  svd: {
    what: 'Garde les k plus grandes valeurs singulières de la matrice image : la meilleure approximation de rang k au sens des moindres carrés (Eckart-Young).',
    when: 'Montre la compaction d’énergie et la structure de faible rang ; regardez la courbe des valeurs singulières et l’énergie conservée.',
    caveat:
      'Aucun standard d’imagerie ne l’utilise ; les artefacts sont des stries horizontales/verticales, pas des blocs.',
  },
  jpeg_dct: {
    what: 'Le cœur avec pertes de JPEG : DCT par blocs 8×8, division par la table de quantification de luminance standard mise à l’échelle par la qualité, arrondi, puis reconstruction. Le codage entropique n’est pas inclus.',
    when: 'Montre les artefacts de blocs, la perte de texture fine et comment la quantification crée de la parcimonie.',
    caveat:
      'Les intensités sont d’abord ramenées à 0…255 comme l’attend JPEG baseline ; en DICOM, les images diagnostiques utilisent une compression sans perte ou JPEG 2000.',
  },
  haar_wavelet: {
    what: 'Transformée de Haar orthonormale multi-niveaux ; la bande d’approximation A est toujours conservée et seuls les plus grands coefficients de détail survivent (seuillage dur).',
    when: 'À comparer à la DCT : pas de grille de blocs, mais des artefacts « en escalier » propres à Haar à forte compression. Les ondelettes (plus lisses) sont à la base de JPEG 2000.',
    caveat:
      'Le rapport de coefficients ignore le codage entropique : ce n’est pas un rapport de tailles de fichier.',
  },
  mpr: {
    what: 'Reconstruction multiplanaire : plans axial, coronal (C_j) et sagittal (S_i) passant par le même point, affichés avec des pixels carrés en millimètres (l’espacement des coupes est pris en compte).',
    when: 'Comprendre l’anatomie en 3D à partir d’une pile de coupes.',
    caveat:
      'Des coupes épaisses (5 mm pour l’IRM du cerveau à coupes épaisses) donnent des vues coronales et sagittales étirées et pixelisées.',
  },
  mip: {
    what: 'Garde le voxel le plus brillant le long de chaque rayon, dans une dalle ou tout le volume.',
    when: 'Vaisseaux injectés, os, nodules pulmonaires (MIP en dalle fine).',
    caveat: 'Perd la profondeur : les structures claires superposées se masquent.',
  },
  minip: {
    what: 'Garde le voxel le plus sombre le long de chaque rayon.',
    when: 'Voies aériennes et piégeage aérique en scanner thoracique (fenêtre poumon).',
    caveat: 'Très sensible au bruit et à l’air hors du corps ; utilisez une dalle fine.',
  },
  mean: {
    what: 'Moyenne les voxels le long de chaque rayon : une coupe épaisse synthétique.',
    when: 'Réduction du bruit au prix de la résolution dans l’axe de projection.',
    caveat: 'Superpose toutes les structures du rayon.',
  },
  volume: {
    what: 'Lance un rayon à travers le volume pour chaque pixel (Levoy, 1988). Une fonction de transfert T donne à chaque échantillon une couleur et une opacité selon son intensité, et le gradient du volume l’éclaire.',
    when: 'Montrer ensemble l’os, les vaisseaux opacifiés et les tissus mous, ou regarder à l’intérieur avec une coupe.',
    caveat:
      'Les couleurs sont un choix, pas une mesure : des tissus de même intensité ont la même couleur, et ce qui est caché dépend du préréglage.',
  },
  surface: {
    what: 'Extrait l’iso-surface V = ℓ par marching cubes (scikit-image) sur un volume légèrement lissé et sous-échantillonné, avec l’espacement des voxels en millimètres.',
    when: 'L’os en CT (ℓ ≈ 250 HU) ; la peau ou le cerveau en IRM.',
    caveat:
      'Un seul seuil ne sépare pas des tissus d’intensités qui se chevauchent ; la table du scanner apparaît aussi.',
  },
}
