// Production always builds the finished casts. Only the offline comparison
// bundles opt out, so that they can replay the original models as controls.
export const detailRigs=typeof __ART_STUDY__==='undefined'||!__ART_STUDY__
