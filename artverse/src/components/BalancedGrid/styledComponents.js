import styled from 'styled-components';

// The height is set from the layout. Tiles are placed with left and top, so no transform is used (a transform
// would trap the position: fixed preview inside the tile).
export const Grid = styled.div`
  position: relative;
  width: 100%;
`;

export const Tile = styled.div`
  position: absolute;
`;
