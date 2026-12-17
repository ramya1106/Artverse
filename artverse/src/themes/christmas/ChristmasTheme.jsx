import { useTheme } from 'styled-components';
import ChristmasDecorations from './ChristmasDecorations';
import './christmas.css';

const ChristmasTheme = () => {
  const { navHeight } = useTheme();
  return (
    <div className="xmas" aria-hidden="true" style={{ '--xmas-nav': navHeight }}>
      <ChristmasDecorations />
    </div>
  );
};

export default ChristmasTheme;
