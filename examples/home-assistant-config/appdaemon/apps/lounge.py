import appdaemon.plugins.hass.hassapi as hass


class LoungeLight(hass.Hass):
    def initialize(self):
        # Report-only: source code is never rewritten automatically.
        self.listen_state(self.changed, "light.lounge_lamp")

    def changed(self, entity, attribute, old, new, kwargs):
        self.log(f"{entity} changed from {old} to {new}")
