import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import * as authApi from '@/api/auth';
import { Button } from '@/components/Button';
import { Icon, type IconName } from '@/components/Icon';
import { Mascot } from '@/components/Mascot';
import { SegmentedControl } from '@/components/SegmentedControl';
import { TextField } from '@/components/TextField';
import { setAppLanguage, SUPPORTED_LANGS } from '@/i18n';
import { useAuthStore } from '@/store/auth-store';
import { useLanguageStore } from '@/store/language-store';
import { colors, radii, shadows, spacing, type } from '@/theme';
import {
  type AuthField,
  type FieldErrors,
  mapAuthError,
  validateAuthForm,
} from '@/utils/auth-errors';

type AuthMode = 'login' | 'signup';

export default function LoginScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const setSession = useAuthStore((state) => state.setSession);
  const preferredLang = useLanguageStore((state) => state.preferredLang);
  const setPreferredLang = useLanguageStore((state) => state.setPreferredLang);

  const [mode, setMode] = useState<AuthMode>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  /** Clearing as the user types keeps a stale error from lingering on a fixed field. */
  function clearFieldError(field: AuthField) {
    setFormError(null);
    setFieldErrors((prev) => {
      if (!prev[field]) {
        return prev;
      }
      const next = { ...prev };
      delete next[field];
      return next;
    });
  }

  function handleChangeMode(nextMode: AuthMode) {
    setMode(nextMode);
    setFieldErrors({});
    setFormError(null);
  }

  /** The language pill cycles through the supported languages. */
  function handleNextLanguage() {
    const current = preferredLang ?? SUPPORTED_LANGS[0];
    const next = SUPPORTED_LANGS[(SUPPORTED_LANGS.indexOf(current) + 1) % SUPPORTED_LANGS.length];
    setPreferredLang(next);
    setAppLanguage(next);
  }

  async function handleSubmit() {
    const errors = validateAuthForm({ mode, name, email, password, t });
    setFieldErrors(errors);
    setFormError(null);
    if (Object.keys(errors).length > 0) {
      return;
    }

    setLoading(true);
    try {
      const response =
        mode === 'signup'
          ? await authApi.register({
              email: email.trim(),
              password,
              name: name.trim(),
              // Seed the account with the language picked before sign-up.
              ...(preferredLang ? { language: preferredLang } : {}),
            })
          : await authApi.login({ email: email.trim(), password });

      // Setting the session authenticates immediately; the root gate then routes a brand
      // new account to Add Child, since it has no children yet.
      const { user, ...tokens } = response;
      setSession(user, tokens);
    } catch (err) {
      const mapped = mapAuthError(err, t);
      setFieldErrors(mapped.fieldErrors);
      setFormError(mapped.formError);
    } finally {
      setLoading(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.select({ ios: 'padding', default: undefined })}
    >
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingTop: insets.top + spacing.sm, paddingBottom: insets.bottom + spacing.xl },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <Pressable
          onPress={handleNextLanguage}
          disabled={loading}
          accessibilityRole="button"
          accessibilityLabel={t('profile.interfaceLanguage')}
          style={({ pressed }) => [styles.langPill, pressed && styles.pressed]}
        >
          <Icon name="globe" size={16} color={colors.inkMuted} />
          <Text style={styles.langPillText}>{preferredLang ?? SUPPORTED_LANGS[0]}</Text>
        </Pressable>

        <View style={styles.hero}>
          <Mascot mood="happy" size={104} />
          <Text style={styles.appName}>{t('app.name')}</Text>
          <Text style={styles.tagline}>{t('app.tagline')}</Text>
          <View style={styles.trustRow}>
            <TrustPill icon="shield-check" label={t('auth.trustData')} />
            <TrustPill icon="stethoscope" label={t('auth.trustMethods')} />
          </View>
        </View>

        <View style={styles.formCard}>
          <SegmentedControl
            value={mode}
            onChange={handleChangeMode}
            options={[
              { label: t('auth.logIn'), value: 'login' },
              { label: t('auth.signUp'), value: 'signup' },
            ]}
          />

          {mode === 'signup' ? (
            <TextField
              label={t('auth.parentName')}
              icon="user"
              value={name}
              onChangeText={(value) => {
                setName(value);
                clearFieldError('name');
              }}
              placeholder={t('auth.parentName')}
              autoCapitalize="words"
              autoComplete="name"
              error={fieldErrors.name}
              editable={!loading}
            />
          ) : null}

          <TextField
            label={t('auth.email')}
            icon="mail"
            value={email}
            onChangeText={(value) => {
              setEmail(value);
              clearFieldError('email');
            }}
            placeholder="name@example.com"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            keyboardType="email-address"
            error={fieldErrors.email}
            editable={!loading}
          />

          <TextField
            label={t('auth.password')}
            icon="lock"
            value={password}
            onChangeText={(value) => {
              setPassword(value);
              clearFieldError('password');
            }}
            placeholder="••••••••"
            secureTextEntry
            autoComplete={mode === 'signup' ? 'new-password' : 'password'}
            error={fieldErrors.password}
            editable={!loading}
          />

          {formError ? (
            <Text style={styles.formError} accessibilityLiveRegion="polite">
              {formError}
            </Text>
          ) : null}

          <Button
            label={mode === 'signup' ? t('auth.submitSignUp') : t('auth.submitLogIn')}
            onPress={handleSubmit}
            loading={loading}
            disabled={loading}
          />
        </View>

        <View style={styles.switchRow}>
          <Text style={styles.switchPrompt}>
            {mode === 'login' ? t('auth.noAccountPrompt') : t('auth.hasAccountPrompt')}{' '}
          </Text>
          <Text
            style={styles.switchLink}
            accessibilityRole="button"
            onPress={() => !loading && handleChangeMode(mode === 'login' ? 'signup' : 'login')}
          >
            {mode === 'login' ? t('auth.signUp') : t('auth.logIn')}
          </Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function TrustPill({ icon, label }: { icon: IconName; label: string }) {
  return (
    <View style={styles.trustPill}>
      <Icon name={icon} size={16} color={colors.primaryDark} />
      <Text style={styles.trustText}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: spacing.screenX,
    gap: spacing.xl,
  },
  pressed: {
    opacity: 0.8,
  },
  langPill: {
    alignSelf: 'flex-end',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
  },
  langPillText: {
    ...type.caption,
    color: colors.ink,
  },
  hero: {
    alignItems: 'center',
    gap: 6,
  },
  appName: {
    ...type.display,
    color: colors.primaryDark,
  },
  tagline: {
    ...type.body,
    color: colors.inkMuted,
    textAlign: 'center',
    maxWidth: 300,
  },
  trustRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    marginTop: 8,
  },
  trustPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radii.pill,
    backgroundColor: colors.primarySoft,
  },
  trustText: {
    ...type.caption,
    color: colors.primaryDark,
  },
  formCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    paddingHorizontal: 16,
    paddingVertical: 20,
    gap: 16,
    ...shadows.card,
  },
  formError: {
    ...type.caption,
    color: colors.error,
    textAlign: 'center',
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    flexWrap: 'wrap',
  },
  switchPrompt: {
    ...type.body,
    color: colors.inkMuted,
  },
  switchLink: {
    ...type.bodyStrong,
    color: colors.primary,
  },
});
