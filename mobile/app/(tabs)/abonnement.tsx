import { Text, View } from "react-native";
import { Check, ShieldCheck } from "lucide-react-native";
import { Screen } from "@/components/Screen";
import { Card } from "@/components/Card";

const ACCESS_LEVELS = [
  {
    id: "gratuit",
    name: "Gratuit",
    description: "Découverte de JurisPurama avec une capacité limitée.",
  },
  {
    id: "essentiel",
    name: "Essentiel",
    description: "Une app PURAMA au choix et ses fonctions PRO.",
  },
  {
    id: "infini",
    name: "Infini",
    description: "Toutes les apps PURAMA et leurs fonctions PRO.",
  },
  {
    id: "legende",
    name: "Légende",
    description: "Tout PURAMA, Outcome OS, agents et automatisations.",
  },
] as const;

export default function AbonnementScreen() {
  return (
    <Screen>
      <View style={{ marginBottom: 24, marginTop: 8 }}>
        <Text style={{ color: "#C9A84C", fontSize: 12, letterSpacing: 2 }}>
          ACCÈS PURAMA
        </Text>
        <Text
          style={{
            color: "#F5F5F7",
            fontSize: 26,
            fontWeight: "700",
            marginTop: 4,
          }}
        >
          Tes droits, dans l’application.
        </Text>
        <Text style={{ color: "#9CA3AF", fontSize: 13, lineHeight: 20, marginTop: 6 }}>
          Connecte-toi avec ton compte PURAMA pour retrouver les droits déjà associés à ton profil.
        </Text>
      </View>

      <Card style={{ marginBottom: 16 }}>
        <View style={{ alignItems: "center", flexDirection: "row", gap: 10 }}>
          <ShieldCheck color="#10B981" size={22} />
          <Text style={{ color: "#F5F5F7", flex: 1, fontSize: 14, lineHeight: 20 }}>
            Aucun achat ni lien d’achat n’est proposé dans l’application mobile.
          </Text>
        </View>
      </Card>

      <View style={{ gap: 12 }}>
        {ACCESS_LEVELS.map((level) => (
          <Card key={level.id} testID={`access-${level.id}`}>
            <View style={{ alignItems: "center", flexDirection: "row", gap: 10 }}>
              <Check color="#10B981" size={18} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: "#F5F5F7", fontSize: 17, fontWeight: "700" }}>
                  {level.name}
                </Text>
                <Text style={{ color: "#9CA3AF", fontSize: 13, lineHeight: 19, marginTop: 3 }}>
                  {level.description}
                </Text>
              </View>
            </View>
          </Card>
        ))}
      </View>
    </Screen>
  );
}
