// What the visitor sees FIRST when the server could not work out their country: one clean prompt, before the gallery and
// before any price. It is never shown inside an artwork, the preview or the payment window. When the country was detected
// (the normal case) nothing is shown at all and the website simply loads.
//
// The choice is remembered in this browser (PricingContext), so the visitor is not asked again. The server only accepts it
// while it cannot detect a country itself, so picking a cheaper region cannot lower the price of a visitor who is detected.
import { useState } from 'react';
import { usePricing } from '../../context/PricingContext';
import { Screen, Card, Brand, Title, Sub, Options, Option, Note, Spin, LoadingScreen } from './styledComponents';

export const GateLoading = () => (
  <LoadingScreen role="status" aria-label="Loading Artverse"><Spin /></LoadingScreen>
);

const CountryGate = () => {
  const { selectable, chooseRegion, failed } = usePricing();
  const [picked, setPicked] = useState(null);
  const [error, setError] = useState(null);

  const choose = async (id) => {
    setPicked(id);
    setError(null);
    await chooseRegion(id);
    // If the choice was refused, the same prompt is still showing: let the visitor try again
    setPicked(null);
  };

  return (
    <Screen>
      <Card aria-labelledby="country-title">
        <Brand>ART<span>V</span>ERSE</Brand>
        <Title id="country-title">Where are you visiting from?</Title>
        <Sub>We could not detect your location automatically. Choose your country or region so we can show prices in the right currency.</Sub>
        <Options role="group" aria-label="Choose your country or region">
          {selectable.map((r) => (
            <Option key={r.id} type="button" $selected={picked === r.id} disabled={picked !== null} onClick={() => choose(r.id).catch((e) => { setError(e.message); setPicked(null); })}>
              <span>{r.name}</span>
              {picked === r.id ? <Spin /> : <small>{r.currency}</small>}
            </Option>
          ))}
        </Options>
        {(error || failed) && <Note role="alert">Something went wrong. Please try again.</Note>}
        <Note>You will only be asked once on this device.</Note>
      </Card>
    </Screen>
  );
};

export default CountryGate;
